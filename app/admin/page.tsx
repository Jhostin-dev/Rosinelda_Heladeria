import Link from "next/link";
import { readAdminDashboard } from "@/lib/admin/dashboard";
import { parseDashboardFilters, type AdminDashboard } from "@/lib/admin/dashboard-model";
import { AdminError } from "@/lib/admin/context";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/pos/session";
import "../caja/pos.css";

const sections = [
  ["/admin/productos", "Productos", "Edita precios, categorías, fotografías y recetas."],
  ["/admin/inventario", "Inventario", "Existencias, alertas y movimientos por sucursal."],
  ["/admin/finanzas", "Finanzas y gastos", "Ventas, impuestos, gastos y resultados por sucursal."],
  ["/sucursales", "Sucursales y cajeros", "Consulta locales y gestiona las asignaciones del personal."],
  ["/caja/ventas", "Ventas del día", "Consulta los cobros y las anulaciones por sucursal."],
  ["/caja/turno", "Turnos de caja", "Consulta y opera el turno de la sucursal."],
  ["/caja/facturas", "Facturas", "Consulta documentos y revisa anulaciones."],
];
const periods = { today: "Hoy", yesterday: "Ayer", week: "Esta semana", last7: "Últimos 7 días", month: "Mes actual" };
const alertLabels = {
  stock_out: "Agotado", stock_low: "Stock bajo", pending_order: "Pedido pendiente", long_shift: "Turno prolongado",
  cash_difference: "Diferencia de caja", unpriced: "Precios pendientes", missing_image: "Imágenes faltantes",
};
const activityLabels: Record<string, string> = {
  inventory_receipt: "Entrada de mercadería", inventory_writeoff: "Merma registrada", inventory_transfer: "Transferencia entre sucursales",
  expense_created: "Gasto registrado", expense_voided: "Gasto anulado",
  shift_opened: "Turno abierto", shift_closed: "Turno cerrado", product_change: "Producto actualizado",
};

function Dashboard({ data }: { data: AdminDashboard }) {
  const { filters, sales, stock, cash, rewards, orders } = data;
  const selectedHours = sales.byHour.filter((bucket) => bucket.count > 0);
  const preset = { period: filters.period,
    ...(filters.period === "custom" ? { from: filters.from, to: filters.to } : {}) };
  const branchName = (id: string | null) => id ? data.branches.find((branch) => branch.id === id)?.name ?? id : "Negocio";
  return <section className="staff-inventory" aria-labelledby="overview-title">
    <h2 id="overview-title">Resumen operativo</h2>
    <nav className="staff-branches" aria-label="Período">
      {Object.entries(periods).map(([period, label]) => <Link key={period} className="text-link"
        aria-current={filters.period === period ? "page" : undefined}
        href={{ pathname: "/admin", query: { period, ...(filters.branchId ? { branchId: filters.branchId } : {}) } }}>{label}</Link>)}
    </nav>
    <nav className="staff-branches" aria-label="Sucursal del resumen">
      <Link className="text-link" aria-current={!filters.branchId ? "page" : undefined}
        href={{ pathname: "/admin", query: preset }}>Todas las sucursales</Link>
      {data.branches.map((branch) => <Link key={branch.id} className="text-link"
        aria-current={filters.branchId === branch.id ? "page" : undefined}
        href={{ pathname: "/admin", query: { ...preset, branchId: branch.id } }}>{branch.name}</Link>)}
    </nav>
    <form className="admin-form" action="/admin" method="get">
      <input type="hidden" name="period" value="custom" />
      {filters.branchId && <input type="hidden" name="branchId" value={filters.branchId} />}
      <fieldset className="pos-fields">
        <label>Desde<input type="date" name="from" defaultValue={filters.from} required /></label>
        <label>Hasta<input type="date" name="to" defaultValue={filters.to} required /></label>
        <button className="button button-outline" type="submit">Aplicar rango</button>
      </fieldset>
    </form>
    <p>{filters.from} a {filters.to} · {data.timeZone}</p>
    {!data.branches.length ? <p>No hay sucursales activas autorizadas.</p> :
      <div className="staff-admin-grid">
        <section className="pos-card"><h3>Ventas cobradas</h3><dl className="pos-totals">
          <div><dt>Hoy</dt><dd>{formatPrice(sales.today.cents)}</dd></div>
          <div><dt>Mes actual</dt><dd>{formatPrice(sales.month.cents)}</dd></div>
          <div><dt>Período seleccionado</dt><dd>{formatPrice(sales.period.cents)} · {sales.period.count} ventas</dd></div>
          <div><dt>Período anterior ({sales.previous.from} a {sales.previous.to})</dt><dd>{formatPrice(sales.previous.cents)} · {sales.previous.count} ventas</dd></div>
          <div><dt>Variación</dt><dd>{sales.previous.deltaPercent === null ? "Sin base comparable" : (sales.previous.deltaPercent > 0 ? "+" : "") + sales.previous.deltaPercent + " %"} · {formatPrice(sales.previous.deltaCents)}</dd></div>
          <div><dt>Ticket promedio</dt><dd>{sales.period.averageCents === null ? "Sin ventas" : formatPrice(sales.period.averageCents)}</dd></div>
          <div><dt>Efectivo web por cobrar</dt><dd>{formatPrice(sales.onlineCashPending.cents)}</dd></div>
        </dl></section>
        <section className="pos-card"><h3>Sucursales y medios de pago</h3><dl className="pos-totals">
          {sales.byBranch.map((branch) => <div key={branch.id}><dt>{branch.name}</dt><dd>{formatPrice(branch.cents)} · {branch.count} ventas · ticket {branch.averageCents === null ? "—" : formatPrice(branch.averageCents)} · {branch.pendingOrders} pedidos por atender</dd></div>)}
          <div><dt>Efectivo</dt><dd>{formatPrice(sales.byMethod.cash)} · {sales.byMethodCounts.cash} ventas</dd></div>
          <div><dt>Tarjeta</dt><dd>{formatPrice(sales.byMethod.card)} · {sales.byMethodCounts.card} ventas</dd></div>
          <div><dt>Transferencia</dt><dd>{formatPrice(sales.byMethod.transfer)} · {sales.byMethodCounts.transfer} ventas</dd></div>
        </dl></section>
        <section className="pos-card"><h3>Ventas por hora</h3>
          {selectedHours.length ? <ul>{selectedHours.map((bucket) => <li key={bucket.hour}>
            {String(bucket.hour).padStart(2, "0")}:00 · {formatPrice(bucket.cents)} · {bucket.count} ventas
          </li>)}</ul> : <p>Sin ventas cobradas en el período.</p>}
        </section>
        <section className="pos-card"><h3>Ventas por categoría</h3>
          {sales.byCategory.length ? <ul>{sales.byCategory.map((category) => <li key={category.id ?? category.name}>
            {category.name} · {formatPrice(category.cents)} · {category.units} unidades
          </li>)}</ul> : <p>Sin ventas cobradas en el período.</p>}
        </section>
        <section className="pos-card"><h3>Pedidos web del período</h3><dl className="pos-totals">
          <div><dt>Total de pedidos</dt><dd>{orders.total}</dd></div>
          <div><dt>Pendientes</dt><dd>{orders.pending}</dd></div>
          <div><dt>Confirmados</dt><dd>{orders.confirmed}</dd></div>
          <div><dt>En preparación</dt><dd>{orders.preparing}</dd></div>
          <div><dt>Listos</dt><dd>{orders.ready}</dd></div>
          <div><dt>Entregados</dt><dd>{orders.delivered}</dd></div>
          <div><dt>Cancelados</dt><dd>{orders.cancelled}</dd></div>
          <div><dt>Por atender ahora</dt><dd>{orders.attention.open} · {orders.attention.pending} sin confirmar</dd></div>
          <div><dt>Antigüedad del pendiente más antiguo</dt><dd>{orders.attention.oldestMinutes === null ? "—" : orders.attention.oldestMinutes + " min"}</dd></div>
          <div><dt>Tiempo medio de preparación</dt><dd>{data.preparation.averageMinutes === null ? "Sin datos" : data.preparation.averageMinutes + " min"} · {data.preparation.samples} pedidos</dd></div>
        </dl></section>
        <section className="pos-card"><h3>Inventario, caja y Club</h3><dl className="pos-totals">
          <div><dt>Insumos agotados</dt><dd>{stock.out}</dd></div>
          <div><dt>Insumos bajo el mínimo</dt><dd>{stock.low}</dd></div>
          <div><dt>Gastos registrados</dt><dd>{formatPrice(data.expensesCents)}</dd></div>
          <div><dt>Turnos abiertos</dt><dd>{cash.openShifts}</dd></div>
          <div><dt>Cierres con diferencia</dt><dd>{cash.closedWithDifference} · {formatPrice(cash.netDifferenceCents)}</dd></div>
          <div><dt>Canjes pendientes</dt><dd>{rewards.pending}</dd></div>
          <div><dt>Canjes completados</dt><dd>{rewards.completed}</dd></div>
        </dl></section>
        <section className="pos-card"><h3>Productos más vendidos</h3>
          {data.products.best.length ? <ul>{data.products.best.map((item) => <li key={item.id ?? item.name}>{item.name} · {item.units}</li>)}</ul> : <p>Sin ventas cobradas en el período.</p>}
          <h3>Menor rotación entre productos vendidos</h3>
          {data.products.lowRotation ? <ul>{data.products.lowRotation.map((item) => <li key={item.id ?? item.name}>{item.name} · {item.units}</li>)}</ul> : <p>Muestra insuficiente en el período.</p>}
          <h3>Productos no disponibles por insumos</h3>
          {data.products.unavailable.length ? <ul>{data.products.unavailable.map((item) => <li key={item.id + item.branchId}>
            {item.name} · {branchName(item.branchId)}
          </li>)}</ul> : <p>Todos los productos con receta tienen insumos suficientes.</p>}
        </section>
        <section className="pos-card"><h3>Gastos por categoría</h3>
          {data.expenses.byCategory.length ? <ul>{data.expenses.byCategory.map((item) => <li key={item.category}>
            {item.category} · {formatPrice(item.cents)}
          </li>)}</ul> : <p>Sin gastos activos en el período.</p>}
        </section>
        <section className="pos-card"><h3>Alertas</h3>
          {data.alerts.length ? <ul>{data.alerts.map((alert) => <li key={[alert.kind, alert.branchId, alert.subject].join(":")}>
            {alertLabels[alert.kind]} · {branchName(alert.branchId)} · {alert.subject}
            {alert.unit && ` · ${alert.unit === "centavos" ? formatPrice(alert.value) : alert.value + " " + alert.unit}`}
          </li>)}</ul> : <p>Sin alertas en las sucursales elegidas.</p>}
        </section>
        <section className="pos-card"><h3>Actividad administrativa</h3>
          {data.activity.length ? <ul>{data.activity.map((item, index) => <li key={item.at + index}>
            {activityLabels[item.kind] ?? item.kind} · {branchName(item.branchId)} · {item.at} UTC
          </li>)}</ul> : <p>Sin actividad en el período.</p>}
        </section>
      </div>}
  </section>;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireAdmin();
  const db = getDatabase();
  const params = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams)) {
    for (const value of Array.isArray(values) ? values : typeof values === "string" ? [values] : []) params.append(key, value);
  }
  const now = new Date();
  let data: AdminDashboard | null = null;
  let error = "";
  try {
    const filters = parseDashboardFilters(params, now);
    if (!filters) throw new AdminError("Selecciona un intervalo válido.");
    if (!db) throw new AdminError("Configura Turso Cloud para consultar el panel.", 503);
    data = await readAdminDashboard(db, staff, filters, now);
  } catch (reason) {
    error = reason instanceof AdminError ? reason.message : "El resumen no está disponible. Intenta nuevamente.";
  }
  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Administración</h1>
    {data ? <Dashboard data={data} /> : <p role="alert" className="pos-error">{error} <Link href="/admin">Volver al resumen</Link></p>}
    <div className="staff-admin-grid">
      {sections.map(([href, title, description]) => <section key={href} className="pos-card">
        <h2><Link className="text-link" href={href}>{title}</Link></h2>
        <p>{description}</p>
      </section>)}
    </div>
  </main>;
}
