import type { Metadata } from "next";
import { PosShift } from "@/components/cash/pos-shift";
import { requireCashier } from "@/lib/pos/session";
import "../../admin/finanzas/finance.css";
import "./shift.css";

export const metadata: Metadata = { title: "Turno de caja | La Rosinelda" };

export default async function ShiftPage() {
  await requireCashier("/caja/turno");
  return <main id="contenido" tabIndex={-1} className="shell section pos-page shift-page">
    <header className="shop-intro">
      <p className="eyebrow">Caja · Turnos</p>
      <h1>Turno de caja</h1>
      <p className="intro">Administración abre el turno del cajero y concilia el cierre. El cajero consulta su turno y las ventas asociadas.</p>
    </header>
    <PosShift />
  </main>;
}
