import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { listActiveBranches } from "@/lib/branches/repository";
import { currentCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import "./checkout.css";

export const metadata: Metadata = { title: "Checkout | La Rosinelda" };

export default async function CheckoutPage() {
  const customer = await currentCustomer();
  const db = getDatabase();
  const branches = db ? await listActiveBranches(db) : [];

  return <main id="contenido" tabIndex={-1} className="shell section checkout-page">
    <header className="shop-intro">
      <p className="eyebrow">Pedido en línea</p>
      <h1>Confirma tu pedido</h1>
      <p className="intro">Revisa tu carrito, elige la sucursal y confirma con un pago simulado.</p>
    </header>
    {branches.length ? <CheckoutForm branches={branches}
      customer={customer ? { name: customer.name, email: customer.email } : null} /> : <p className="catalog-status" role="status">
      No hay sucursales activas para recibir pedidos. Intenta más tarde.
    </p>}
  </main>;
}
