import type { Metadata } from "next";
import { Gift, History, TicketCheck } from "lucide-react";
import { getDatabase } from "@/lib/db/client";
import { requireAdmin } from "@/lib/pos/session";
import "../operations.css";
import "../finanzas/finance.css";

export const metadata: Metadata = { title: "Recompensas | La Rosinelda" };

export default async function AdminRewardsPage() {
  const staff = await requireAdmin("/admin/recompensas");
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar recompensas.");
  const scope = `WITH scope AS (SELECT b.id FROM branches b JOIN staff_organizations so
    ON so.organization_id=b.organization_id WHERE so.staff_id=?) `;
  const [summary, recent, branches] = await db.batch([
    {
      sql: scope + `SELECT
        (SELECT COUNT(*) FROM loyalty_redemption_requests WHERE branch_id IN (SELECT id FROM scope) AND status='pending') AS pending,
        (SELECT COUNT(*) FROM loyalty_redemption_requests WHERE branch_id IN (SELECT id FROM scope) AND status='confirmed') AS confirmed,
        (SELECT COUNT(*) FROM loyalty_redemption_requests WHERE branch_id IN (SELECT id FROM scope) AND status='cancelled') AS cancelled,
        (SELECT COALESCE(SUM(points_delta),0) FROM loyalty_entries WHERE order_id IN (SELECT id FROM orders WHERE branch_id IN (SELECT id FROM scope)) AND kind='earn' AND points_delta>0)
          + (SELECT COALESCE(SUM(points_delta),0) FROM public_order_loyalty_entries WHERE order_id IN (SELECT id FROM public_orders WHERE branch_id IN (SELECT id FROM scope)) AND kind='earn' AND points_delta>0) AS issued,
        (SELECT COALESCE(SUM(reward_cost),0) FROM loyalty_redemptions WHERE branch_id IN (SELECT id FROM scope)) AS used`,
      args: [staff.id],
    },
    {
      sql: scope + `SELECT r.code,r.status,r.reward_cost,r.created_at,rr.name AS reward_name,b.name AS branch_name,
          COALESCE(ca.display_name,c.account_code,'Cliente') AS customer
        FROM loyalty_redemption_requests r
        JOIN loyalty_rewards rr ON rr.id=r.reward_id
        JOIN branches b ON b.id=r.branch_id
        JOIN customers c ON c.id=r.customer_id
        LEFT JOIN customer_accounts ca ON ca.customer_id=c.id
        WHERE r.branch_id IN (SELECT id FROM scope) ORDER BY r.created_at DESC,r.code DESC LIMIT 20`,
      args: [staff.id],
    },
    {
      sql: scope + `SELECT b.name,
        (SELECT COUNT(*) FROM loyalty_redemptions lr WHERE lr.branch_id=b.id) AS redemptions,
        (SELECT COALESCE(SUM(le.points_delta),0) FROM loyalty_entries le
          JOIN orders o ON o.id=le.order_id WHERE le.kind='earn' AND o.branch_id=b.id) AS pos_stamps,
        (SELECT COALESCE(SUM(pole.points_delta),0) FROM public_order_loyalty_entries pole
          JOIN public_orders po ON po.id=pole.order_id WHERE pole.kind='earn' AND po.branch_id=b.id) AS web_stamps
        FROM branches b WHERE b.id IN (SELECT id FROM scope) AND b.active=1 ORDER BY b.name`,
      args: [staff.id],
    },
  ], "read");
  const row = summary.rows[0];
  const labels: Record<string, string> = { pending: "Pendiente", confirmed: "Confirmado", cancelled: "Cancelado" };
  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Recompensas</h1>
    <p className="admin-help">Sellos y canjes registrados en tus sucursales.</p>
    <div className="ops-stats">
      <div><span><TicketCheck size={16} aria-hidden /> Pendientes</span><strong>{Number(row?.pending ?? 0)}</strong></div>
      <div><span><Gift size={16} aria-hidden /> Canjes confirmados</span><strong>{Number(row?.confirmed ?? 0)}</strong></div>
      <div><span><History size={16} aria-hidden /> Sellos emitidos</span><strong>{Number(row?.issued ?? 0)}</strong></div>
      <div><span>Sellos utilizados</span><strong>{Number(row?.used ?? 0)}</strong></div>
      <div><span>Canjes cancelados</span><strong>{Number(row?.cancelled ?? 0)}</strong></div>
    </div>
    <section className="pos-card">
      <h2>Actividad por sucursal</h2>
      {branches.rows.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Actividad de recompensas por sucursal">
        <table className="finance-table">
          <thead><tr><th>Sucursal</th><th>Canjes</th><th>Sellos de caja</th><th>Sellos web</th></tr></thead>
          <tbody>{branches.rows.map((branch) => <tr key={String(branch.name)}>
            <th scope="row">{String(branch.name)}</th>
            <td>{Number(branch.redemptions)}</td>
            <td>{Number(branch.pos_stamps)}</td>
            <td>{Number(branch.web_stamps)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p>No hay sucursales activas.</p>}
    </section>
    <section className="pos-card">
      <h2>Historial reciente de canjes</h2>
      {recent.rows.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Historial de canjes">
        <table className="finance-table">
          <thead><tr><th>Código</th><th>Cliente</th><th>Recompensa</th><th>Sucursal</th><th>Estado</th><th>Fecha (UTC)</th></tr></thead>
          <tbody>{recent.rows.map((item) => <tr key={String(item.code)}>
            <th scope="row">{String(item.code)}</th>
            <td>{String(item.customer)}</td>
            <td>{String(item.reward_name)}</td>
            <td>{String(item.branch_name)}</td>
            <td>{labels[String(item.status)] ?? String(item.status)}</td>
            <td>{String(item.created_at)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p>Aún no hay solicitudes de canje.</p>}
    </section>
  </main>;
}
