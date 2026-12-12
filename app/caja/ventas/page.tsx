import { BranchLinks } from "@/components/staff/branch-links";
import { InvoiceHistory, PosDashboard } from "@/components/pos/dashboard";
import { staffView } from "@/lib/pos/staff-view";
import "../pos.css";

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ branchId?: string }> }) {
  const { branchId } = await searchParams;
  const view = await staffView(branchId);
  return <main id="contenido" tabIndex={-1} className="shell section pos-page">
    <h1 className="staff-page-title">Ventas del día</h1>
    <BranchLinks href="/caja/ventas" branches={view.branches} selected={view.branchId} />
    <PosDashboard data={view.dashboard} />
    <InvoiceHistory invoices={view.dashboard.invoices} />
  </main>;
}
