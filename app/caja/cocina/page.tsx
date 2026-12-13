import type { Metadata } from "next";
import { KitchenBoard } from "@/components/checkout/kitchen-board";
import "../pedidos/orders.css";

export const metadata: Metadata = { title: "Cocina | La Rosinelda" };

export default function KitchenPage() {
  return <main id="contenido" tabIndex={-1} className="shell section pos-orders-page kitchen-page">
    <header className="shop-intro">
      <p className="eyebrow">Punto de venta</p>
      <h1>Cocina</h1>
      <p className="intro">Confirma pedidos y sigue su preparación hasta la entrega.</p>
    </header>
    <KitchenBoard />
  </main>;
}
