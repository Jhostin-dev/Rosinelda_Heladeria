import { notFound } from "next/navigation";
import { InventoryForm } from "@/components/staff/inventory-form";
import { InventoryTransferForm, InventoryWasteForm } from "@/components/staff/inventory-operations";
import { BranchLinks } from "@/components/staff/branch-links";
import { listBranches } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { requireAdmin } from "@/lib/pos/session";
import "../../caja/pos.css";

const unitLabels: Record<string, string> = {
  unidad: "unidades", u: "unidades", g: "gramos", kg: "kilogramos", ml: "mililitros", l: "litros",
};

function unitLabel(unit: string) {
  return unitLabels[unit] ?? unit;
}

function quantity(value: number, unit: string) {
  return value + " " + unitLabel(unit);
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ branchId?: string }> }) {
  const staff = await requireAdmin();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar el inventario.");
  const access = await listBranches(db, staff);
  const branches = access?.branches.filter((branch) => branch.active) ?? [];
  const { branchId } = await searchParams;
  const selected = branchId ?? branches[0]?.id;
  if (!selected || !branches.some((branch) => branch.id === selected)) notFound();
  const [balances, movements, operations] = await db.batch([
    {
      sql: "SELECT i.id,i.name,b.unit,b.available_quantity, b.threshold, b.available_quantity <= b.threshold AS low FROM branch_inventory_status b JOIN ingredients i ON i.id=b.ingredient_id WHERE b.branch_id=? ORDER BY low DESC,i.name",
      args: [selected],
    },
    {
      sql: "SELECT m.id,i.name,i.unit,m.quantity_delta,m.reason,m.created_at FROM stock_movements m JOIN ingredients i ON i.id=m.ingredient_id WHERE m.branch_id=? ORDER BY m.created_at DESC,m.rowid DESC LIMIT 25",
      args: [selected],
    },
    {
      sql: `SELECT 'Merma' AS kind,i.name,i.unit,w.quantity,w.reason,NULL AS other_branch,w.created_at
          FROM inventory_writeoffs w JOIN ingredients i ON i.id=w.ingredient_id WHERE w.branch_id=?
        UNION ALL
        SELECT 'Transferencia',i.name,i.unit,t.quantity,t.reason,
          CASE WHEN t.from_branch_id=? THEN t.to_branch_id ELSE t.from_branch_id END,t.created_at
          FROM inventory_transfers t JOIN ingredients i ON i.id=t.ingredient_id
          WHERE t.from_branch_id=? OR t.to_branch_id=?
        ORDER BY created_at DESC LIMIT 12`,
      args: [selected, selected, selected, selected],
    },
  ], "read");
  const ingredients = balances.rows.map((row) => ({
    id: String(row.id), name: String(row.name), unit: String(row.unit), minimum: Number(row.threshold),
  }));
  const low = balances.rows.filter((row) => Number(row.low) === 1).length;
  const units = [...new Set(balances.rows.map((row) => String(row.unit)))];

  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Inventario</h1>
    <BranchLinks href="/admin/inventario" branches={branches} selected={selected} />
    <section className="pos-card inventory-guide" aria-labelledby="inventory-guide-title">
      <h2 id="inventory-guide-title">Cómo funciona el inventario</h2>
      <ol>
        <li><strong>Entrada:</strong> suma existencias a la sucursal seleccionada.</li>
        <li><strong>Venta:</strong> descuenta automáticamente los ingredientes de la receta.</li>
        <li><strong>Merma:</strong> resta producto dañado o no vendido, con motivo auditado.</li>
        <li><strong>Transferencia:</strong> mueve la misma cantidad entre dos sucursales.</li>
      </ol>
      <p className="admin-help">Cantidades en la unidad de cada insumo: {units.length ? units.map(unitLabel).join(", ") : "sin insumos"}. No se convierten unidades automáticamente.</p>
    </section>
    <section className="pos-card">
      <h2>Existencias</h2>
      <p>{low} ingredientes con stock bajo</p>
      <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Existencias de ingredientes">
        <table><thead><tr><th scope="col">Ingrediente</th><th scope="col">Disponible</th><th scope="col">Umbral</th><th scope="col">Estado</th></tr></thead>
          <tbody>{balances.rows.map((row) => <tr key={String(row.id)}>
            <td>{String(row.name)}</td><td>{quantity(Number(row.available_quantity), String(row.unit))}</td>
            <td>{quantity(Number(row.threshold), String(row.unit))}</td>
            <td><span className={"admin-badge " + (Number(row.low) ? "warn" : "ok")}>{Number(row.low) ? "Stock bajo" : "Disponible"}</span></td>
          </tr>)}</tbody></table>
      </div>
    </section>
    <h2 className="inventory-section-title">Operaciones de inventario</h2>
    <div className="admin-inventory-grid" key={selected}>
      <section className="pos-card" aria-label="Entrada de mercadería">
        <h2>Entrada de mercadería</h2>
        <InventoryForm branch={selected} ingredients={ingredients} />
      </section>
      <section className="pos-card" aria-label="Registrar merma">
        <h2>Registrar merma</h2>
        <InventoryWasteForm branch={selected} ingredients={ingredients} />
      </section>
      <section className="pos-card" aria-label="Transferir entre sucursales">
        <h2>Transferir entre sucursales</h2>
        <InventoryTransferForm branch={selected} branches={branches} ingredients={ingredients} />
      </section>
      <section className="pos-card" aria-label="Configurar mínimos">
        <h2>Configurar mínimos</h2>
        <InventoryForm branch={selected} ingredients={ingredients} minimum />
      </section>
    </div>
    <section className="pos-card">
      <h2>Mermas y transferencias recientes</h2>
      {operations.rows.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Mermas y transferencias">
        <table><thead><tr><th scope="col">Tipo</th><th scope="col">Ingrediente</th><th scope="col">Cantidad</th><th scope="col">Motivo</th><th scope="col">Sucursal relacionada</th><th scope="col">Fecha (UTC)</th></tr></thead>
          <tbody>{operations.rows.map((row, index) => <tr key={String(row.created_at) + index}>
            <td>{String(row.kind)}</td><td>{String(row.name)}</td>
            <td>{quantity(Number(row.quantity), String(row.unit))}</td><td>{String(row.reason)}</td>
            <td>{row.other_branch === null ? "—" : branches.find((branch) => branch.id === row.other_branch)?.name ?? String(row.other_branch)}</td>
            <td>{String(row.created_at)}</td>
          </tr>)}</tbody></table>
      </div> : <p>Sin mermas ni transferencias registradas en esta sucursal.</p>}
    </section>
    <section className="pos-card">
      <h2>Movimientos recientes</h2>
      {movements.rows.length ? <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Movimientos de inventario">
        <table><thead><tr><th scope="col">Ingrediente</th><th scope="col">Cantidad</th><th scope="col">Motivo</th><th scope="col">Fecha (UTC)</th></tr></thead>
          <tbody>{movements.rows.map((row) => <tr key={String(row.id)}>
            <td>{String(row.name)}</td><td>{Number(row.quantity_delta) > 0 ? "+" : ""}{quantity(Number(row.quantity_delta), String(row.unit))}</td>
            <td>{String(row.reason)}</td><td>{String(row.created_at)}</td>
          </tr>)}</tbody></table>
      </div> : <p>Sin movimientos registrados en esta sucursal.</p>}
    </section>
  </main>;
}
