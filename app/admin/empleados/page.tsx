import { EmployeeManager } from "@/components/staff/employee-manager";
import { listEmployees } from "@/lib/admin/employees";
import { listBranches } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { requireAdmin } from "@/lib/pos/session";
import "../../caja/pos.css";

export const metadata = { title: "Personal | La Rosinelda" };

export default async function EmployeesPage() {
  const staff = await requireAdmin();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para administrar el personal.");
  const access = await listBranches(db, staff);
  if (!access) throw new Error("Tu cuenta no pertenece a una organización activa.");
  const employees = await listEmployees(db, staff);
  const branches = access.branches.filter((branch) => branch.active).map(({ id, name }) => ({ id, name }));

  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Personal</h1>
    <p>Gestiona las cuentas del personal y asigna el acceso de cada persona a sus sucursales.</p>
    <EmployeeManager employees={employees} branches={branches} />
  </main>;
}
