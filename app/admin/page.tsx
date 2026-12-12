import Link from "next/link";
import { readAdminDashboard } from "@/lib/admin/dashboard";
import { parseDashboardFilters, type AdminDashboard } from "@/lib/admin/dashboard-model";
import { AdminError } from "@/lib/admin/context";
import { getDatabase } from "@/lib/db/client";
import { isDemoEnvironment } from "@/lib/demo-environment";
import { OperationsDashboard, OperationsNavigation } from "@/components/staff/operations-dashboard";
import { requireAdmin } from "@/lib/pos/session";
import "./operations.css";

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
  return <main id="contenido" tabIndex={-1} className="ops-workspace">
    <div className="ops-frame"><OperationsNavigation />
      {data ? <OperationsDashboard data={data} demoEnvironment={isDemoEnvironment()} /> : <section className="ops-error"><h1>Administración</h1><p role="alert">{error}</p><Link className="text-link" href="/admin">Volver al resumen</Link></section>}
    </div>
  </main>;
}
