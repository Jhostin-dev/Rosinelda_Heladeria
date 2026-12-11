import type { Metadata } from "next";
import { CartView } from "@/components/shop/cart-view";

export const metadata: Metadata = { title: "Carrito | La Rosinelda" };

export default function CartPage() {
  return <main id="contenido" tabIndex={-1} className="shell section shop-page">
    <header className="shop-intro">
      <h1>Tu carrito</h1>
      <p className="intro">Revisa tus helados, cantidades y total.</p>
    </header>
    <CartView />
  </main>;
}
