import "server-only";
import type { Client, InValue, Row } from "@libsql/client/web";
import { listBranches } from "@/lib/branches/repository";
import type { Staff } from "@/lib/pos/auth";
import { confirmedOnline, onlineAccountingDate, recognizedOnline } from "@/lib/finance/recognition";
import { AdminError } from "./context";
import {
  comparisonWindow, dashboardWindows, rangeDays,
  type AdminDashboard, type CategorySales, type DashboardAlert, type DashboardFilters,
} from "./dashboard-model";

const scope = "WITH scope AS (SELECT value AS id FROM json_each(?))";
const recognized = `${scope}, recognized AS (
  SELECT 'pos' AS channel,o.id,o.branch_id,o.created_at AS at,date(o.created_at,'-5 hours') AS day,
    o.total_cents AS cents, COALESCE(pd.method,CASE WHEN pay.method='simulated_cash' THEN 'cash' ELSE 'card' END) AS method
  FROM orders o JOIN scope s ON s.id=o.branch_id
  JOIN payments pay ON pay.order_id=o.id LEFT JOIN pos_payment_details pd ON pd.attempt_id=pay.attempt_id
  WHERE o.status='paid'
  UNION ALL
  SELECT 'online',p.id,p.branch_id,${onlineAccountingDate},date(${onlineAccountingDate},'-5 hours'),p.total_cents,pp.method
  FROM public_orders p JOIN scope s ON s.id=p.branch_id JOIN public_order_payments pp ON pp.order_id=p.id
  WHERE ${recognizedOnline} AND pp.status='authorized' AND pp.method='card'
)`;

export async function readAdminDashboard(db: Client, staff: Staff, filters: DashboardFilters, now = new Date()): Promise<AdminDashboard> {
  if (staff.role !== "admin") throw new AdminError("Solo administración puede consultar el dashboard.", 403);
  const access = await listBranches(db, staff);
  if (!access) throw new AdminError("Tu cuenta no pertenece a una organización activa.", 403);
  const branches = access.branches.filter((branch) => branch.active)
    .map(({ id, name, code }) => ({ id, name, code }));
  if (filters.branchId && !branches.some((branch) => branch.id === filters.branchId)) {
    throw new AdminError("No tienes acceso a esta sucursal.", 403);
  }
  const selected = branches.filter((branch) => !filters.branchId || filters.branchId === branch.id);
  const ids = JSON.stringify(selected.map((branch) => branch.id));
  const { today, monthStart } = dashboardWindows(now);
  const { from, to } = filters;
  const previous = comparisonWindow(filters);
  const query = (sql: string, ...args: InValue[]) => ({ sql, args: [ids, ...args] });

  const [
    salesRows, pendingCash, orders, ranking, expenses, shifts, stock, rewards, requests,
    shiftAlerts, catalog, activity, hourly, attention, unavailable, pendingByBranch,
  ] = await db.batch([
    query(`${recognized}, filters AS (SELECT ? AS start,? AS finish,? AS prevStart,? AS prevFinish,? AS today,? AS monthStart)
      SELECT branch_id,method,
        COUNT(*) FILTER (WHERE day BETWEEN start AND finish) AS period_count,
        COALESCE(SUM(cents) FILTER (WHERE day BETWEEN start AND finish),0) AS period_cents,
        COUNT(*) FILTER (WHERE day BETWEEN prevStart AND prevFinish) AS previous_count,
        COALESCE(SUM(cents) FILTER (WHERE day BETWEEN prevStart AND prevFinish),0) AS previous_cents,
        COUNT(*) FILTER (WHERE day=today) AS today_count,
        COALESCE(SUM(cents) FILTER (WHERE day=today),0) AS today_cents,
        COUNT(*) FILTER (WHERE day BETWEEN monthStart AND today) AS month_count,
        COALESCE(SUM(cents) FILTER (WHERE day BETWEEN monthStart AND today),0) AS month_cents
      FROM recognized CROSS JOIN filters
      WHERE day BETWEEN start AND finish OR day BETWEEN prevStart AND prevFinish
        OR day=today OR day BETWEEN monthStart AND today
      GROUP BY branch_id,method`, from, to, previous.from, previous.to, today, monthStart),
    query(`${scope} SELECT COUNT(*) AS count,COALESCE(SUM(p.total_cents),0) AS cents FROM public_orders p
      JOIN scope s ON s.id=p.branch_id WHERE ${confirmedOnline} AND p.payment_method='cash' AND p.payment_status='pending'
      AND date(${onlineAccountingDate},'-5 hours') BETWEEN ? AND ?`, from, to),
    query(`${scope} SELECT status,COUNT(*) AS count FROM public_orders p JOIN scope s ON s.id=p.branch_id
      WHERE date(p.created_at,'-5 hours') BETWEEN ? AND ? GROUP BY status`, from, to),
    query(`${recognized}, sale_window AS (SELECT * FROM recognized WHERE day BETWEEN ? AND ?), lines AS (
        SELECT i.product_id,i.name,i.quantity,i.line_subtotal_cents AS cents,p.category_id,c.name AS category_name
        FROM order_items i JOIN sale_window w ON w.id=i.order_id AND w.channel='pos'
        LEFT JOIN products p ON p.id=i.product_id LEFT JOIN categories c ON c.id=p.category_id
        UNION ALL
        SELECT i.product_id,i.name,i.quantity,i.line_subtotal_cents,p.category_id,c.name
        FROM public_order_items i JOIN sale_window w ON w.id=i.order_id AND w.channel='online'
        LEFT JOIN products p ON p.id=i.product_id LEFT JOIN categories c ON c.id=p.category_id
      ), totals AS (
        SELECT l.product_id,COALESCE(p.name,MIN(l.name)) AS name,
          MIN(l.category_id) AS category_id,COALESCE(MIN(l.category_name),'Personalizados') AS category_name,
          SUM(l.quantity) AS units,SUM(l.cents) AS cents
        FROM lines l LEFT JOIN products p ON p.id=l.product_id
        GROUP BY CASE WHEN l.product_id IS NULL THEN 'custom:' || l.name ELSE 'product:' || l.product_id END
      )
      SELECT product_id,name,category_id,category_name,units,cents,
        ROW_NUMBER() OVER (ORDER BY units DESC,name,product_id) AS high,
        ROW_NUMBER() OVER (ORDER BY units ASC,name,product_id) AS low
      FROM totals ORDER BY high`, from, to),
    query(`${scope} SELECT e.category,COALESCE(SUM(e.amount_cents),0) AS cents FROM expenses e
      JOIN scope s ON s.id=e.branch_id WHERE e.status='active' AND e.expense_date BETWEEN ? AND ?
      GROUP BY e.category ORDER BY cents DESC,e.category`, from, to),
    query(`${scope}, filters AS (SELECT ? AS start,? AS finish)
      SELECT COUNT(*) FILTER (WHERE status='open') AS open,
        COUNT(*) FILTER (WHERE difference_cents<>0 AND date(closed_at,'-5 hours') BETWEEN start AND finish) AS differences,
        COALESCE(SUM(difference_cents) FILTER (WHERE date(closed_at,'-5 hours') BETWEEN start AND finish),0) AS cents
      FROM cash_shifts c JOIN scope s ON s.id=c.branch_id CROSS JOIN filters`, from, to),
    query(`${scope} SELECT b.branch_id,i.name,b.unit,b.available_quantity,
        COUNT(*) FILTER (WHERE b.available_quantity<=0) OVER () AS out_count,
        COUNT(*) FILTER (WHERE b.available_quantity>0) OVER () AS low_count
      FROM branch_inventory_status b JOIN ingredients i ON i.id=b.ingredient_id JOIN scope s ON s.id=b.branch_id
      WHERE b.available_quantity<=b.threshold ORDER BY b.available_quantity,i.name,b.branch_id LIMIT 12`),
    query(`${scope} SELECT
        (SELECT COUNT(*) FROM loyalty_redemption_requests r JOIN scope s ON s.id=r.branch_id WHERE r.status='pending') AS pending,
        (SELECT COUNT(*) FROM loyalty_redemptions r JOIN scope s ON s.id=r.branch_id
         WHERE date(r.created_at,'-5 hours') BETWEEN ? AND ?) AS completed`, from, to),
    query(`${scope} SELECT p.branch_id,p.code FROM public_orders p JOIN scope s ON s.id=p.branch_id
      WHERE p.status='pending' ORDER BY p.created_at,p.id LIMIT 8`),
    query(`${scope}, filters AS (SELECT ? AS start,? AS finish,? AS current)
      SELECT c.branch_id,c.id,
        CASE WHEN c.status='open' THEN 'long_shift' ELSE 'cash_difference' END AS kind,
        CASE WHEN c.status='open' THEN CAST((unixepoch(current)-unixepoch(c.opened_at))/3600 AS INTEGER)
          ELSE c.difference_cents END AS value
      FROM cash_shifts c JOIN scope s ON s.id=c.branch_id CROSS JOIN filters
      WHERE (c.status='open' AND unixepoch(current)-unixepoch(c.opened_at)>=43200)
        OR (c.status='closed' AND c.difference_cents<>0 AND date(c.closed_at,'-5 hours') BETWEEN start AND finish)
      ORDER BY COALESCE(c.closed_at,c.opened_at) DESC,c.id LIMIT 12`, from, to, now.toISOString()),
    {
      sql: `SELECT COUNT(*) FILTER (WHERE p.price_cents<=0) AS unpriced,
          COUNT(*) FILTER (WHERE i.product_id IS NULL) AS missing
        FROM products p JOIN categories c ON c.id=p.category_id AND c.active=1
        LEFT JOIN product_images i ON i.product_id=p.id WHERE p.active=1 AND p.is_demo=0 AND ?=1`,
      args: [Number(selected.length > 0)],
    },
    query(`${scope}, events AS (
      SELECT 'inventory_receipt' AS kind,m.branch_id,m.created_at AS at FROM inventory_receipts r
        JOIN stock_movements m ON m.id=r.movement_id JOIN scope s ON s.id=m.branch_id
      UNION ALL SELECT 'inventory_writeoff',w.branch_id,w.created_at FROM inventory_writeoffs w JOIN scope s ON s.id=w.branch_id
      UNION ALL SELECT 'inventory_transfer',t.from_branch_id,t.created_at FROM inventory_transfers t JOIN scope s ON s.id=t.from_branch_id
      UNION ALL SELECT 'expense_' || a.event_type,e.branch_id,a.created_at FROM expense_audit_events a
        JOIN expenses e ON e.id=a.expense_id JOIN scope s ON s.id=e.branch_id
      UNION ALL SELECT 'shift_' || e.event_type,c.branch_id,e.created_at FROM cash_shift_events e
        JOIN cash_shifts c ON c.id=e.shift_id JOIN scope s ON s.id=c.branch_id
      UNION ALL SELECT 'product_change',NULL,a.created_at FROM admin_product_changes a
        JOIN staff_organizations so ON so.staff_id=a.staff_id
        JOIN staff_organizations actor ON actor.organization_id=so.organization_id AND actor.staff_id=?
        WHERE ?=1
    ) SELECT kind,branch_id,at FROM events WHERE date(at,'-5 hours') BETWEEN ? AND ?
      ORDER BY at DESC,kind,branch_id LIMIT 15`, staff.id, Number(!filters.branchId && selected.length > 0), from, to),
    query(`${recognized}, filters AS (SELECT ? AS start,? AS finish)
      SELECT CAST(strftime('%H',at,'-5 hours') AS INTEGER) AS hour,COUNT(*) AS count,COALESCE(SUM(cents),0) AS cents
      FROM recognized CROSS JOIN filters WHERE day BETWEEN start AND finish GROUP BY hour ORDER BY hour`, from, to),
    query(`${scope}, filters AS (SELECT ? AS start,? AS finish,? AS now)
      SELECT
        COUNT(*) FILTER (WHERE p.status='pending') AS pending_now,
        COUNT(*) FILTER (WHERE p.status IN ('pending','confirmed','preparing','ready')) AS open_now,
        CAST(MIN(CASE WHEN p.status='pending' THEN (julianday(now)-julianday(p.created_at))*1440 END) AS INTEGER) AS oldest_minutes,
        COUNT(*) FILTER (WHERE p.ready_at IS NOT NULL AND p.confirmed_at IS NOT NULL
          AND p.ready_at>=p.confirmed_at AND date(p.ready_at,'-5 hours') BETWEEN start AND finish) AS ready_samples,
        COALESCE(AVG(CASE WHEN p.ready_at IS NOT NULL AND p.confirmed_at IS NOT NULL
          AND p.ready_at>=p.confirmed_at AND date(p.ready_at,'-5 hours') BETWEEN start AND finish
          THEN (julianday(p.ready_at)-julianday(p.confirmed_at))*1440 END),0) AS average_minutes
      FROM public_orders p JOIN scope s ON s.id=p.branch_id CROSS JOIN filters`, from, to, now.toISOString()),
    query(`${scope}, need AS (
        SELECT r.product_id,ri.ingredient_id,ri.quantity FROM recipes r
        JOIN recipe_items ri ON ri.recipe_id=r.id
        JOIN products p ON p.id=r.product_id AND p.active=1 AND p.purchasable=1
      ), missing AS (
        SELECT n.product_id,s.id AS branch_id FROM need n JOIN scope s
        LEFT JOIN branch_inventory_status bi ON bi.branch_id=s.id AND bi.ingredient_id=n.ingredient_id
        WHERE COALESCE(bi.available_quantity,0) < n.quantity
      )
      SELECT DISTINCT m.product_id,p.name,m.branch_id FROM missing m JOIN products p ON p.id=m.product_id
      ORDER BY p.name,m.branch_id LIMIT 12`),
    query(`${scope} SELECT p.branch_id,COUNT(*) AS count FROM public_orders p JOIN scope s ON s.id=p.branch_id
      WHERE p.status IN ('pending','confirmed','preparing','ready') GROUP BY p.branch_id`),
  ], "read");

  const count = (row: Row | undefined, key: string) => Number(row?.[key] ?? 0);
  const previousCounts = { count: 0, cents: 0 };
  const sales: AdminDashboard["sales"] = {
    today: { count: 0, cents: 0 }, month: { count: 0, cents: 0 }, period: { count: 0, cents: 0, averageCents: null },
    previous: { ...previous, count: 0, cents: 0, deltaCents: 0, deltaPercent: null, deltaCount: 0 },
    byBranch: selected.map((branch) => ({ ...branch, count: 0, cents: 0, averageCents: null, pendingOrders: 0 })),
    byMethod: { cash: 0, card: 0, transfer: 0 },
    byMethodCounts: { cash: 0, card: 0, transfer: 0 },
    byHour: Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0, cents: 0 })),
    byCategory: [],
    onlineCashPending: { count: count(pendingCash.rows[0], "count"), cents: count(pendingCash.rows[0], "cents") },
  };
  const summaryByBranch = new Map(sales.byBranch.map((branch) => [branch.id, branch]));
  for (const row of salesRows.rows) {
    for (const period of ["today", "month", "period"] as const) {
      sales[period].count += count(row, period + "_count");
      sales[period].cents += count(row, period + "_cents");
    }
    previousCounts.count += count(row, "previous_count");
    previousCounts.cents += count(row, "previous_cents");
    const branch = summaryByBranch.get(String(row.branch_id));
    if (branch) {
      branch.count += count(row, "period_count");
      branch.cents += count(row, "period_cents");
    }
    const method = row.method;
    if (method === "cash" || method === "card" || method === "transfer") {
      sales.byMethod[method] += count(row, "period_cents");
      sales.byMethodCounts[method] += count(row, "period_count");
    }
  }
  if (sales.period.count) sales.period.averageCents = Math.round(sales.period.cents / sales.period.count);
  for (const branch of sales.byBranch) {
    if (branch.count) branch.averageCents = Math.round(branch.cents / branch.count);
  }
  for (const row of pendingByBranch.rows) {
    const branch = summaryByBranch.get(String(row.branch_id));
    if (branch) branch.pendingOrders = count(row, "count");
  }
  sales.previous.count = previousCounts.count;
  sales.previous.cents = previousCounts.cents;
  sales.previous.deltaCents = sales.period.cents - previousCounts.cents;
  sales.previous.deltaCount = sales.period.count - previousCounts.count;
  sales.previous.deltaPercent = previousCounts.cents === 0 ? null
    : Math.round((sales.previous.deltaCents * 1000) / previousCounts.cents) / 10;
  for (const row of hourly.rows) {
    const bucket = sales.byHour[count(row, "hour")];
    if (bucket) {
      bucket.count = count(row, "count");
      bucket.cents = count(row, "cents");
    }
  }

  const orderCounts: AdminDashboard["orders"] = {
    total: 0, pending: 0, confirmed: 0, preparing: 0, ready: 0, delivered: 0, cancelled: 0,
    attention: { pending: count(attention.rows[0], "pending_now"), open: count(attention.rows[0], "open_now"), oldestMinutes: null },
  };
  const orderStatuses = ["pending", "confirmed", "preparing", "ready", "delivered", "cancelled"] as const;
  for (const row of orders.rows) {
    const status = String(row.status);
    if ((orderStatuses as readonly string[]).includes(status)) {
      const ordersInState = count(row, "count");
      orderCounts[status as (typeof orderStatuses)[number]] = ordersInState;
      orderCounts.total += ordersInState;
    }
  }
  if (orderCounts.attention.pending) orderCounts.attention.oldestMinutes = count(attention.rows[0], "oldest_minutes");

  const ranked = (row: Row) => ({ id: row.product_id === null ? null : String(row.product_id), name: String(row.name), units: count(row, "units") });
  const categories = new Map<string, CategorySales>();
  for (const row of ranking.rows) {
    const id = row.category_id === null ? null : String(row.category_id);
    const key = id ?? "custom";
    const entry = categories.get(key) ?? { id, name: String(row.category_name), units: 0, cents: 0 };
    entry.units += count(row, "units");
    entry.cents += count(row, "cents");
    categories.set(key, entry);
  }
  sales.byCategory = [...categories.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));

  const alerts: DashboardAlert[] = stock.rows.map((row) => ({
    kind: count(row, "available_quantity") <= 0 ? "stock_out" : "stock_low",
    subject: String(row.name), branchId: String(row.branch_id), value: count(row, "available_quantity"), unit: String(row.unit),
  }));
  for (const row of requests.rows) alerts.push({ kind: "pending_order", branchId: String(row.branch_id), subject: String(row.code), value: 1, unit: null });
  for (const row of shiftAlerts.rows) alerts.push({
    kind: row.kind === "long_shift" ? "long_shift" : "cash_difference",
    branchId: String(row.branch_id), subject: String(row.id), value: count(row, "value"), unit: row.kind === "long_shift" ? "h" : "centavos",
  });
  for (const [key, kind, subject] of [["unpriced", "unpriced", "Productos sin precio"], ["missing", "missing_image", "Productos sin imagen"]] as const) {
    const value = count(catalog.rows[0], key);
    if (value) alerts.push({ kind, branchId: null, subject, value, unit: "productos" });
  }
  const averageMinutes = count(attention.rows[0], "ready_samples")
    ? Math.round(count(attention.rows[0], "average_minutes")) : null;
  return {
    generatedAt: now.toISOString(), timeZone: "America/Guayaquil", filters, branches, sales, orders: orderCounts,
    products: {
      best: ranking.rows.slice(0, 8).map(ranked),
      lowRotation: rangeDays(filters) >= 7 && sales.period.count >= 10 && ranking.rows.length >= 2
        ? ranking.rows.filter((row) => count(row, "low") <= 5).sort((a, b) => count(a, "low") - count(b, "low")).map(ranked)
        : null,
      unavailable: unavailable.rows.map((row) => ({
        id: String(row.product_id), name: String(row.name), branchId: String(row.branch_id),
      })),
    },
    expensesCents: expenses.rows.reduce((sum, row) => sum + count(row, "cents"), 0),
    expenses: { byCategory: expenses.rows.map((row) => ({ category: String(row.category), cents: count(row, "cents") })) },
    cash: {
      openShifts: count(shifts.rows[0], "open"), closedWithDifference: count(shifts.rows[0], "differences"),
      netDifferenceCents: count(shifts.rows[0], "cents"),
    },
    stock: { low: count(stock.rows[0], "low_count"), out: count(stock.rows[0], "out_count") },
    rewards: { pending: count(rewards.rows[0], "pending"), completed: count(rewards.rows[0], "completed") },
    preparation: { averageMinutes, samples: count(attention.rows[0], "ready_samples") },
    alerts,
    activity: activity.rows.map((row) => ({ kind: String(row.kind), branchId: row.branch_id === null ? null : String(row.branch_id), at: String(row.at) })),
  };
}
