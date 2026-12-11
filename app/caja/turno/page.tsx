import type { Metadata } from "next";
import { PosShift } from "@/components/cash/pos-shift";
import "../../admin/finanzas/finance.css";
import "./shift.css";

export const metadata: Metadata = { title: "Turno de caja | La Rosinelda" };

export default function ShiftPage() {
  return <main id="contenido" tabIndex={-1} className="shell section pos-page shift-page">
    <header className="shop-intro">
      <p className="eyebrow">Caja · Turnos</p>
      <h1>Turno de caja</h1>
      <p className="intro">Abre el turno con el fondo inicial y ciérralo con el efectivo contado. El cierre queda auditado.</p>
    </header>
    <PosShift />
  </main>;
}
