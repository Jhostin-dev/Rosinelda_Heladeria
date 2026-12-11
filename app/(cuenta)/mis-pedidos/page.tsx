import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { AccountHeading } from "@/components/customer/account-heading";
import { OrderList } from "@/components/customer/order-list";
import { Button } from "@/components/ui/button";
import { getCustomerOrders } from "@/lib/customers/repository";
import { requireCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Mis pedidos | La Rosinelda" };

export default async function OrdersPage() {
  const customer = await requireCustomer();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar los pedidos.");
  const orders = await getCustomerOrders(db, customer.id, 50);
  const paid = orders.filter((order) => order.status === "paid");
  const spent = paid.reduce((sum, order) => sum + order.total, 0);

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <AccountHeading customer={customer} title="Mis pedidos"
      description="Este es el historial de compras asociadas a tu código de membresía." />

    <div className="customer-stats" aria-label="Resumen de compras">
      <div><span>{orders.length}</span><p>Compras registradas</p></div>
      <div><span>{paid.length}</span><p>Compras válidas</p></div>
      <div><span>{formatPrice(spent)}</span><p>Total pagado</p></div>
    </div>

    <section className="customer-section" aria-labelledby="orders-title">
      <div className="account-section-heading">
        <div><h2 id="orders-title">Historial de compras</h2><p>Las compras anuladas conservan su registro y sus sellos se revierten.</p></div>
        {!orders.length && <Button asChild variant="outline"><Link href="/catalogo"><ShoppingBag size={17} aria-hidden /> Ir al catálogo</Link></Button>}
      </div>
      <OrderList orders={orders} />
    </section>
  </main>;
}
