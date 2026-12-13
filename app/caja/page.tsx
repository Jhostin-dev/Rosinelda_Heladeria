import type { Metadata } from "next";
import { PosCheckout } from "@/components/pos/checkout";
import { requireCashier } from "@/lib/pos/session";
import "./pos.css";

export const metadata: Metadata = { title: "Punto de venta | La Rosinelda" };

export default async function CajaPage() {
  await requireCashier("/caja");
  return <main id="contenido" tabIndex={-1} className="shell section pos-page pos-workspace">
    <header className="shop-intro">
      <p className="eyebrow">Rosinelda Smart</p>
      <h1>Punto de venta</h1>
    </header>
    <PosCheckout />
  </main>;
}
