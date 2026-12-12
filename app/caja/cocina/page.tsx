import type { Metadata } from "next";
import { KitchenBoard } from "@/components/checkout/kitchen-board";
import "../pedidos/orders.css";

export const metadata: Metadata = { title: "Cocina | La Rosinelda" };

export default function KitchenPage() {
  return <main id="contenido" tabIndex={-1} className="shell section pos-orders-page">
    <header className="shop-intro">
      <p className="eyebrow">Caja · Cocina</p>
      <h1>Tablero de preparación</h1>
      <p className="intro">Confirma, prepara y entrega los pedidos de tus sucursales autorizadas. Cada columna respeta las transiciones del servidor.</p>
    </header>
    <KitchenBoard />
  </main>;
}
