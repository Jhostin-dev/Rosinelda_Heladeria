import { PosRedemptions } from "@/components/pos/redemptions";
import { requireStaff } from "@/lib/pos/session";
import "../pos.css";

export default async function RewardsPage() {
  await requireStaff();
  return <main id="contenido" tabIndex={-1} className="shell section pos-page">
    <h1 className="staff-page-title">Recompensas</h1>
    <PosRedemptions />
  </main>;
}
