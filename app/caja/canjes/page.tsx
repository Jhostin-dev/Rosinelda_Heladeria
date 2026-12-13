import { PosRedemptions } from "@/components/pos/redemptions";
import { requireCashier } from "@/lib/pos/session";
import "../pos.css";

export default async function RewardsPage() {
  await requireCashier("/caja/canjes");
  return <main id="contenido" tabIndex={-1} className="shell section pos-page">
    <h1 className="staff-page-title">Recompensas</h1>
    <PosRedemptions />
  </main>;
}
