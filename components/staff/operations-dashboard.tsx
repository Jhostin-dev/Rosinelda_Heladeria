import Link from "next/link";
import { ArrowDownRight, ArrowRight, CalendarDays, ChevronDown, CircleAlert, ClipboardList, Gift, LayoutDashboard, Package, ReceiptText, Store, Timer, Users, Wallet } from "lucide-react";
import type { AdminDashboard } from "@/lib/admin/dashboard-model";
import { formatPrice } from "@/lib/money";

const menus = [
  { label: "Operación", links: [[LayoutDashboard, "/admin", "Resumen"], [ClipboardList, "/caja/pedidos", "Pedidos web"], [ClipboardList, "/caja/cocina", "Cocina"], [Timer, "/caja/turno", "Turnos"], [ReceiptText, "/caja/facturas", "Facturas"]] },
  { label: "Gestión", links: [[Package, "/admin/productos", "Productos"], [Store, "/admin/inventario", "Inventario"], [Users, "/admin/empleados", "Personal"], [Wallet, "/admin/finanzas", "Finanzas y gastos"], [Store, "/sucursales", "Sucursales"], [Gift, "/caja/canjes", "Recompensas"]] },
] as const;
const periods = { today: "Hoy", yesterday: "Ayer", week: "Esta semana", last7: "Últimos 7 días", month: "Mes actual" };
const alerts = {
  stock_out: ["Agotado", "/admin/inventario"], stock_low: ["Stock bajo", "/admin/inventario"],
  pending_order: ["Pedido pendiente", "/caja/pedidos"], long_shift: ["Turno prolongado", "/caja/turno"],
  cash_difference: ["Diferencia de caja", "/admin/finanzas"], unpriced: ["Precios pendientes", "/admin/productos"],
  missing_image: ["Imágenes faltantes", "/admin/productos"],
} as const;
const activityLabels: Record<string, string> = {
  inventory_receipt: "Entrada de mercadería", inventory_writeoff: "Merma registrada", inventory_transfer: "Transferencia entre sucursales",
  expense_created: "Gasto registrado", expense_voided: "Gasto anulado",
  shift_opened: "Turno abierto", shift_closed: "Turno cerrado", product_change: "Producto actualizado",
};
const dateLabel = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "UTC" });
const activityDate = new Intl.DateTimeFormat("es-EC", { dateStyle: "short", timeStyle: "short", timeZone: "America/Guayaquil" });

export function OperationsNavigation() {
  const navigation = <nav aria-label="Secciones de administración">
      {menus.map(({ label, links }) => <div className="ops-menu" key={label}>
        <p>{label}</p>
        {links.map(([Icon, href, name]) => <Link key={href} href={href} aria-current={href === "/admin" ? "page" : undefined}>
          <Icon size={17} aria-hidden /> {name}
        </Link>)}
      </div>)}
    </nav>;
  const pointOfSale = <Link className="ops-cash-link" href="/caja">Abrir punto de venta <ArrowRight size={16} aria-hidden /></Link>;
  return <aside className="ops-sidebar">
    <div className="ops-desktop-nav">
      {navigation}
      {pointOfSale}
    </div>
    <div className="ops-mobile-panel">
      <details className="ops-mobile-nav">
        <summary>Secciones de administración <ChevronDown size={16} aria-hidden /></summary>
        {navigation}
      </details>
      {pointOfSale}
    </div>
  </aside>;
}

function Bars({ entries, money = false }: { entries: { name: string; value: number }[]; money?: boolean }) {
  if (!entries.some((row) => row.value > 0)) return <p className="ops-empty">Sin movimientos en el período.</p>;
  const maximum = Math.max(...entries.map((row) => row.value));
  return <ul className="ops-bars">{entries.map(({ name, value }, index) => <li key={name + index}>
    <div><span>{name}</span><strong>{money ? formatPrice(value) : value}</strong></div>
    <span className="ops-bar-track" aria-hidden><span style={{ width: (value / maximum * 100) + "%" }} /></span>
  </li>)}</ul>;
}

export function OperationsDashboard({ data, demoEnvironment }: { data: AdminDashboard; demoEnvironment: boolean }) {
  const { filters, sales, stock, cash, rewards, orders } = data;
  const periodQuery = { period: filters.period, ...(filters.period === "custom" ? { from: filters.from, to: filters.to } : {}) };
  const branchName = (id: string | null) => id ? data.branches.find((item) => item.id === id)?.name ?? id : "Negocio";
  const branches = [{ id: "", name: "Todas las sucursales" }, ...data.branches];
  const alertTarget = (alert: AdminDashboard["alerts"][number]) => {
    const path = alerts[alert.kind][1];
    return path === "/admin/inventario" && alert.branchId
      ? { pathname: path, query: { branchId: alert.branchId } } : path;
  };
  const dateRange = [filters.from, filters.to].map((date) => dateLabel.format(new Date(date + "T00:00:00Z")));
  return <section className="ops-content" aria-labelledby="overview-title">
    <header className="ops-heading">
      <p className="eyebrow">Administración</p>
      <h1 id="overview-title">Resumen operativo</h1>
      {demoEnvironment && <p className="demo-label demo-environment">Entorno de demostración · Los indicadores pueden incluir ventas de prueba.</p>}
      <p className="ops-date"><CalendarDays size={17} aria-hidden /> {dateRange[0]}{filters.from !== filters.to && " – " + dateRange[1]}</p>
    </header>
    <div className="ops-filters">
      <nav aria-label="Período" className="ops-pills ops-period">
        {Object.entries(periods).map(([period, label]) => <Link key={period} aria-current={filters.period === period ? "page" : undefined}
          href={{ pathname: "/admin", query: { period, ...(filters.branchId ? { branchId: filters.branchId } : {}) } }}>{label}</Link>)}
      </nav>
      <details className="ops-custom" open={filters.period === "custom" || undefined}>
        <summary>Rango personalizado <ChevronDown size={15} aria-hidden /></summary>
        <form action="/admin" method="get">
          <input type="hidden" name="period" value="custom" />
          {filters.branchId && <input type="hidden" name="branchId" value={filters.branchId} />}
          <label>Desde<input type="date" name="from" defaultValue={filters.from} required /></label>
          <label>Hasta<input type="date" name="to" defaultValue={filters.to} required /></label>
          <button className="button button-outline" type="submit">Aplicar rango</button>
        </form>
      </details>
      <nav aria-label="Sucursal del resumen" className="ops-pills ops-branches">
        <span className="ops-filter-label" aria-hidden>Sucursal</span>
        {branches.map((branch) => <Link key={branch.id} aria-current={(filters.branchId ?? "") === branch.id ? "page" : undefined}
          href={{ pathname: "/admin", query: { ...periodQuery, ...(branch.id ? { branchId: branch.id } : {}) } }}>{branch.name}</Link>)}
      </nav>
    </div>
    {!data.branches.length ? <p className="ops-empty">No hay sucursales activas autorizadas.</p> : <>
      <div className="ops-overview">
        <section className="ops-sales" aria-labelledby="ops-sales">
          <h2 id="ops-sales">Ventas cobradas</h2>
          <p className="ops-amount">{formatPrice(sales.period.cents)}</p>
          <p>{sales.period.count} {sales.period.count === 1 ? "venta" : "ventas"} en el período</p>
          <p className="ops-comparison">Período anterior: {formatPrice(sales.previous.cents)} · {sales.previous.deltaPercent === null ? "sin base comparable" : (sales.previous.deltaPercent > 0 ? "+" : "") + sales.previous.deltaPercent + " %"}</p>
          <dl>
            <div><dt>Hoy</dt><dd>{formatPrice(sales.today.cents)}</dd></div>
            <div><dt>Mes actual</dt><dd>{formatPrice(sales.month.cents)}</dd></div>
            <div><dt>Ticket promedio</dt><dd>{sales.period.averageCents === null ? "-" : formatPrice(sales.period.averageCents)}</dd></div>
          </dl>
        </section>
        <section className="ops-focus" aria-labelledby="ops-focus">
          <h2 id="ops-focus">Requiere atención</h2>
          <Link href="/caja/pedidos"><span><ClipboardList size={20} aria-hidden /> Pedidos por atender ahora</span><strong>{orders.attention.open}</strong></Link>
          <Link href="/admin/inventario"><span><CircleAlert size={20} aria-hidden /> Insumos agotados</span><strong>{stock.out}</strong></Link>
          <Link href="/caja/turno"><span><Timer size={20} aria-hidden /> Turnos abiertos</span><strong>{cash.openShifts}</strong></Link>
        </section>
      </div>
      <div className="ops-stats">
        <div><span>Pedidos web</span><strong>{orders.total}</strong></div>
        <div><span>Efectivo web por cobrar</span><strong>{formatPrice(sales.onlineCashPending.cents)}</strong></div>
        <div><span>Gastos del período</span><strong>{formatPrice(data.expensesCents)}</strong></div>
        <div><span>Canjes pendientes</span><strong>{rewards.pending}</strong></div>
      </div>
      <div className="ops-columns">
        <section className="ops-panel"><h2>Ventas por sucursal</h2>
          <Bars entries={sales.byBranch.map((item) => ({ name: item.name, value: item.cents }))} money />
        </section>
        <section className="ops-panel"><h2>Formas de pago</h2>
          <Bars entries={[{ name: "Efectivo", value: sales.byMethod.cash }, { name: "Tarjeta", value: sales.byMethod.card }, { name: "Transferencia", value: sales.byMethod.transfer }]} money />
        </section>
        <section className="ops-panel"><h2>Ventas por hora</h2>
          <Bars entries={sales.byHour.filter((bucket) => bucket.count > 0)
            .map((bucket) => ({ name: String(bucket.hour).padStart(2, "0") + ":00", value: bucket.cents }))} money />
        </section>
        <section className="ops-panel"><h2>Ventas por categoría</h2>
          <Bars entries={sales.byCategory.map((category) => ({ name: category.name, value: category.cents }))} money />
        </section>
        <section className="ops-panel"><h2>Gastos por categoría</h2>
          <Bars entries={data.expenses.byCategory.map((expense) => ({ name: expense.category, value: expense.cents }))} money />
        </section>
        <section className="ops-panel"><h2>Alertas operativas</h2>
          {data.alerts.length ? <ul className="ops-alerts">{data.alerts.slice(0, 5).map((alert) => <li key={[alert.kind, alert.branchId, alert.subject].join(":")}>
            <Link href={alertTarget(alert)}><span><strong>{alerts[alert.kind][0]}</strong><small>{alert.subject} · {branchName(alert.branchId)}{alert.unit && " · " + (alert.unit === "centavos" ? formatPrice(alert.value) : alert.value + " " + alert.unit)}</small></span><ArrowDownRight size={16} aria-hidden /></Link>
          </li>)}</ul> : <p className="ops-empty">Sin alertas en las sucursales elegidas.</p>}
          {data.alerts.length > 5 && <details className="ops-more"><summary>Ver {data.alerts.length - 5} alertas más</summary>
            <ul className="ops-alerts">{data.alerts.slice(5).map((alert) => <li key={[alert.kind, alert.branchId, alert.subject].join(":")}>
              <Link href={alertTarget(alert)}><span><strong>{alerts[alert.kind][0]}</strong><small>{alert.subject} · {branchName(alert.branchId)}{alert.unit && " · " + (alert.unit === "centavos" ? formatPrice(alert.value) : alert.value + " " + alert.unit)}</small></span><ArrowDownRight size={16} aria-hidden /></Link>
            </li>)}</ul>
          </details>}
        </section>
        <section className="ops-panel"><h2>Productos más vendidos</h2>
          <Bars entries={data.products.best.map((item) => ({ name: item.name, value: item.units }))} />
          <h3>Menor rotación</h3>
          {data.products.lowRotation ? <Bars entries={data.products.lowRotation.map((item) => ({ name: item.name, value: item.units }))} /> : <p className="ops-empty">Muestra insuficiente en el período.</p>}
        </section>
      </div>
      <section className="ops-panel"><h2>Productos sin insumos suficientes</h2>
        {data.products.unavailable.length ? <ul className="ops-alerts">{data.products.unavailable.map((product) => <li key={product.id + product.branchId}>
          <span><strong>{product.name}</strong><small>{branchName(product.branchId)}</small></span>
        </li>)}</ul> : <p className="ops-empty">Todos los productos con receta tienen insumos suficientes.</p>}
      </section>
      <section className="ops-panel"><h2>Actividad administrativa</h2>
        {data.activity.length ? <table className="ops-activity">
          <thead><tr><th scope="col">Actividad</th><th scope="col">Sucursal</th><th scope="col">Hora local</th></tr></thead>
          <tbody>{data.activity.map((item, index) => <tr key={item.at + index}>
            <td>{activityLabels[item.kind] ?? item.kind}</td><td>{branchName(item.branchId)}</td>
            <td>{activityDate.format(new Date(item.at.replace(" ", "T").replace(/Z?$/, "Z")))}</td>
          </tr>)}</tbody>
        </table> : <p className="ops-empty">Sin actividad en el período.</p>}
      </section>
      <details className="ops-panel ops-more"><summary>Más indicadores operativos</summary>
        <dl className="ops-detail-list">
          <div><dt>Confirmados</dt><dd>{orders.confirmed}</dd></div><div><dt>En preparación</dt><dd>{orders.preparing}</dd></div>
          <div><dt>Listos</dt><dd>{orders.ready}</dd></div><div><dt>Entregados</dt><dd>{orders.delivered}</dd></div>
          <div><dt>Cancelados</dt><dd>{orders.cancelled}</dd></div><div><dt>Insumos bajo el mínimo</dt><dd>{stock.low}</dd></div>
          <div><dt>Cierres con diferencia</dt><dd>{cash.closedWithDifference} · {formatPrice(cash.netDifferenceCents)}</dd></div>
          <div><dt>Canjes completados</dt><dd>{rewards.completed}</dd></div>
          <div><dt>Pendientes sin confirmar</dt><dd>{orders.attention.pending}</dd></div>
          <div><dt>Pendiente más antiguo</dt><dd>{orders.attention.oldestMinutes === null ? "-" : orders.attention.oldestMinutes + " min"}</dd></div>
          <div><dt>Tiempo medio de preparación</dt><dd>{data.preparation.averageMinutes === null ? "Sin datos" : data.preparation.averageMinutes + " min"} · {data.preparation.samples} pedidos</dd></div>
          <div><dt>Productos sin insumos</dt><dd>{data.products.unavailable.length}</dd></div>
        </dl>
      </details>
    </>}
  </section>;
}
