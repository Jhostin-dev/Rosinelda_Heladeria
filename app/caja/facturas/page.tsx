import { BranchLinks } from "@/components/staff/branch-links";
import { InvoiceHistory } from "@/components/pos/dashboard";
import { staffView } from "@/lib/pos/staff-view";
import "../pos.css";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ branchId?: string }> }) {
  const { branchId } = await searchParams;
  const view = await staffView(branchId);
  return <main id="contenido" tabIndex={-1} className="shell section pos-page">
    <h1 className="staff-page-title">Facturas internas</h1>
    <BranchLinks href="/caja/facturas" branches={view.branches} selected={view.branchId} />
    <InvoiceHistory invoices={view.dashboard.invoices} />
  </main>;
}
