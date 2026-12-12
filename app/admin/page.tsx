import Link from "next/link";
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

export default async function AdminPage() {
  await requireAdmin();
  return <main id="contenido" tabIndex={-1} className="shell section pos-page">
    <h1 className="staff-page-title">Administración</h1>
    <div className="staff-admin-grid">
      {sections.map(([href, title, description]) => <section key={href} className="pos-card">
        <h2><Link className="text-link" href={href}>{title}</Link></h2>
        <p>{description}</p>
      </section>)}
    </div>
  </main>;
}
