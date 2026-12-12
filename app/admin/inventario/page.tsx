import { notFound } from "next/navigation";
import { InventoryForm } from "@/components/staff/inventory-form";
import { BranchLinks } from "@/components/staff/branch-links";
import { listBranches } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { requireAdmin } from "@/lib/pos/session";
import "../../caja/pos.css";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ branchId?: string }> }) {
  const staff = await requireAdmin();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar el inventario.");
  const access = await listBranches(db, staff);
  const branches = access?.branches.filter((branch) => branch.active) ?? [];
  const { branchId } = await searchParams;
  const selected = branchId ?? branches[0]?.id;
  if (!selected || !branches.some((branch) => branch.id === selected)) notFound();
  const [balances, movements] = await db.batch([
    {
      sql: "SELECT i.id,i.name,b.unit,b.available_quantity, b.threshold, b.available_quantity <= b.threshold AS low FROM branch_inventory_status b JOIN ingredients i ON i.id=b.ingredient_id WHERE b.branch_id=? ORDER BY low DESC,i.name",
      args: [selected],
    },
    {
      sql: "SELECT m.id,i.name,i.unit,m.quantity_delta,m.reason,m.created_at FROM stock_movements m JOIN ingredients i ON i.id=m.ingredient_id WHERE m.branch_id=? ORDER BY m.created_at DESC,m.rowid DESC LIMIT 25",
      args: [selected],
    },
  ], "read");
  const ingredients = balances.rows.map((row) => ({
    id: String(row.id), name: String(row.name), unit: String(row.unit), minimum: Number(row.threshold),
  }));
  const low = balances.rows.filter((row) => Number(row.low) === 1).length;

  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Inventario</h1>
    <BranchLinks href="/admin/inventario" branches={branches} selected={selected} />
    <div className="admin-inventory-grid" key={selected}>
      <section className="pos-card" aria-label="Entrada de mercadería">
        <h2>Entrada de mercadería</h2>
        <InventoryForm branch={selected} ingredients={ingredients} />
      </section>
      <section className="pos-card" aria-label="Configurar mínimos">
        <h2>Configurar mínimos</h2>
        <InventoryForm branch={selected} ingredients={ingredients} minimum />
      </section>
    </div>
    <section className="pos-card">
      <h2>Existencias</h2>
      <p>{low} ingredientes con stock bajo</p>
      <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Existencias de ingredientes">
        <table><thead><tr><th scope="col">Ingrediente</th><th scope="col">Disponible</th><th scope="col">Umbral</th><th scope="col">Estado</th></tr></thead>
          <tbody>{balances.rows.map((row) => <tr key={String(row.id)}>
            <td>{String(row.name)}</td><td>{String(row.available_quantity)} {String(row.unit)}</td>
            <td>{String(row.threshold)} {String(row.unit)}</td><td>{Number(row.low) ? "Stock bajo" : "Disponible"}</td>
          </tr>)}</tbody></table>
      </div>
    </section>
    <section className="pos-card">
      <h2>Movimientos recientes</h2>
      {movements.rows.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Movimientos de inventario">
        <table><thead><tr><th scope="col">Ingrediente</th><th scope="col">Cantidad</th><th scope="col">Motivo</th><th scope="col">Fecha (UTC)</th></tr></thead>
          <tbody>{movements.rows.map((row) => <tr key={String(row.id)}>
            <td>{String(row.name)}</td><td>{Number(row.quantity_delta) > 0 ? "+" : ""}{String(row.quantity_delta)} {String(row.unit)}</td>
            <td>{String(row.reason)}</td><td>{String(row.created_at)}</td>
          </tr>)}</tbody></table>
      </div> : <p>Sin movimientos registrados en esta sucursal.</p>}
    </section>
  </main>;
}
