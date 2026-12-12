import "server-only";
import type { Client, Row } from "@libsql/client/web";
import { invoiceNumber } from "@/lib/pos/model";
import {
  loyaltyProgress,
  normalizeMembershipCode,
  type CustomerDashboard,
  type CustomerOrder,
  type CustomerOrderDetail,
  type CustomerSession,
  type OrderStatus,
  type LoyaltyEntry,
  type LoyaltyReward,
} from "./model";

const orderQuery = `
  SELECT o.id,o.status,o.created_at,o.subtotal_cents,o.discount_cents,o.tax_cents,o.tax_bps,o.total_cents,
    i.series_code,i.number,
    (SELECT COUNT(*) FROM order_items x WHERE x.order_id=o.id) AS item_count,
    (SELECT COALESCE(SUM(x.quantity),0) FROM order_items x WHERE x.order_id=o.id) AS units,
    (SELECT COALESCE(SUM(le.points_delta),0) FROM loyalty_entries le
      WHERE le.order_id=o.id AND le.customer_id=o.customer_id) AS points
  FROM orders o
  LEFT JOIN invoices i ON i.order_id=o.id
  WHERE o.customer_id=? AND o.status IN ('paid','void')
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT ?`;

const entryQuery = `
  SELECT id,kind,points_delta,created_at,order_id,series_code,number
  FROM (
    SELECT le.id,le.kind,le.points_delta,le.created_at,le.order_id,i.series_code,i.number
    FROM loyalty_entries le
    LEFT JOIN invoices i ON i.order_id=le.order_id
    WHERE le.customer_id=?
    UNION ALL
    SELECT p.id,p.kind,p.points_delta,p.created_at,p.order_id,NULL AS series_code,NULL AS number
    FROM public_order_loyalty_entries p
    WHERE p.customer_id=?
  )
  ORDER BY created_at DESC,id DESC
  LIMIT ?`;

const rewardQuery = `
  SELECT r.id,r.name,r.points_required,p.name AS product_name
  FROM loyalty_rewards r
  JOIN products p ON p.id=r.product_id
  WHERE r.active=1
  ORDER BY r.points_required,r.name`;

function readOrder(row: Row): CustomerOrder {
  return {
    id: String(row.id),
    status: String(row.status) as OrderStatus,
    createdAt: String(row.created_at),
    subtotal: Number(row.subtotal_cents),
    discount: Number(row.discount_cents),
    tax: Number(row.tax_cents),
    taxBps: Number(row.tax_bps),
    total: Number(row.total_cents),
    invoice: row.series_code === null ? null : invoiceNumber(String(row.series_code), Number(row.number)),
    points: Number(row.points),
    itemCount: Number(row.item_count),
    units: Number(row.units),
  };
}

function limitOf(value: number) {
  return Math.max(1, Math.min(50, Math.trunc(value)));
}

export async function getCustomerPoints(db: Client, customerId: string) {
  const result = await db.execute({
    sql: "SELECT COALESCE(points,0) AS points FROM loyalty_available_balances WHERE customer_id=?",
    args: [customerId],
  });
  return Number(result.rows[0]?.points ?? 0);
}

export async function getCustomerOrders(db: Client, customerId: string, limit = 20): Promise<CustomerOrder[]> {
  const result = await db.execute({ sql: orderQuery, args: [customerId, limitOf(limit)] });
  return result.rows.map(readOrder);
}

export async function getLoyaltyEntries(db: Client, customerId: string, limit = 20): Promise<LoyaltyEntry[]> {
  const result = await db.execute({ sql: entryQuery, args: [customerId, customerId, limitOf(limit)] });
  return result.rows.map((row) => ({
    id: String(row.id),
    kind: String(row.kind) as LoyaltyEntry["kind"],
    points: Number(row.points_delta),
    createdAt: String(row.created_at),
    orderId: String(row.order_id),
    invoice: row.series_code === null ? null : invoiceNumber(String(row.series_code), Number(row.number)),
  }));
}

export async function getLoyaltyRewards(db: Client, points: number): Promise<LoyaltyReward[]> {
  const result = await db.execute(rewardQuery);
  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    pointsRequired: Number(row.points_required),
    productName: String(row.product_name),
    available: points >= Number(row.points_required),
  }));
}

export async function getCustomerDashboard(db: Client, customer: CustomerSession): Promise<CustomerDashboard> {
  const [points, orders, entries, rewards] = await Promise.all([
    getCustomerPoints(db, customer.id),
    getCustomerOrders(db, customer.id, 20),
    getLoyaltyEntries(db, customer.id, 20),
    getLoyaltyRewards(db, 0),
  ]);
  const progress = loyaltyProgress(points);
  return {
    customer,
    points,
    stamps: progress.stamps,
    freeRewards: progress.freeRewards,
    orders,
    entries,
    rewards: rewards.map((reward) => ({ ...reward, available: points >= reward.pointsRequired })),
  };
}

export async function getCustomerOrder(db: Client, customerId: string, orderId: string): Promise<CustomerOrderDetail | null> {
  const header = await db.execute({
    sql: `SELECT o.id,o.status,o.created_at,o.subtotal_cents,o.discount_cents,o.tax_cents,o.tax_bps,o.total_cents,
      i.series_code,i.number,i.issued_at,v.reason AS void_reason,
      (SELECT COUNT(*) FROM order_items x WHERE x.order_id=o.id) AS item_count,
      (SELECT COALESCE(SUM(x.quantity),0) FROM order_items x WHERE x.order_id=o.id) AS units,
      (SELECT COALESCE(SUM(le.points_delta),0) FROM loyalty_entries le
        WHERE le.order_id=o.id AND le.customer_id=o.customer_id) AS points
      FROM orders o
      LEFT JOIN invoices i ON i.order_id=o.id
      LEFT JOIN invoice_voids v ON v.invoice_id=i.id
      WHERE o.id=? AND o.customer_id=? AND o.status IN ('paid','void')`,
    args: [orderId, customerId],
  });
  const row = header.rows[0];
  if (!row) return null;

  const [detail, payment] = await Promise.all([
    db.execute({
      sql: `SELECT name,quantity,unit_price_cents,line_subtotal_cents,configuration
        FROM order_items WHERE order_id=? ORDER BY line_no`,
      args: [orderId],
    }),
    db.execute({
      sql: `SELECT COALESCE(pd.method, CASE p.method WHEN 'simulated_cash' THEN 'cash' ELSE 'card' END) AS method,
        p.amount_cents,pd.tendered_cents,pd.change_cents
        FROM payments p LEFT JOIN pos_payment_details pd ON pd.attempt_id=p.attempt_id
        WHERE p.order_id=? LIMIT 1`,
      args: [orderId],
    }),
  ]);

  const order = readOrder(row);
  const pay = payment.rows[0];
  return {
    ...order,
    issuedAt: row.issued_at === null ? null : String(row.issued_at),
    voidReason: row.void_reason === null ? null : String(row.void_reason),
    lines: detail.rows.map((line) => ({
      name: String(line.name),
      quantity: Number(line.quantity),
      unitPrice: Number(line.unit_price_cents),
      subtotal: Number(line.line_subtotal_cents),
      configuration: line.configuration === null ? null : String(line.configuration),
    })),
    payment: pay ? {
      method: String(pay.method),
      amount: Number(pay.amount_cents),
      tendered: pay.tendered_cents === null ? null : Number(pay.tendered_cents),
      change: pay.change_cents === null ? null : Number(pay.change_cents),
    } : null,
  };
}

export async function findMemberForPos(db: Client, code: string, byIdentity = false) {
  const normalized = byIdentity ? code : normalizeMembershipCode(code);
  const result = await db.execute({
    sql: `SELECT c.id,c.account_code,a.display_name,COALESCE(b.points,0) AS points
      FROM customers c
      JOIN customer_accounts a ON a.customer_id=c.id
      LEFT JOIN loyalty_available_balances b ON b.customer_id=c.id
      WHERE (${byIdentity ? "a.identity_digest" : "c.account_code"})=? AND c.active=1`,
    args: [normalized],
  });
  const row = result.rows[0];
  if (!row) return null;
  const points = Number(row.points);
  const progress = loyaltyProgress(points);
  return {
    id: String(row.id),
    name: String(row.display_name),
    accountCode: String(row.account_code),
    points,
    stamps: progress.stamps,
    freeRewards: progress.freeRewards,
  };
}
