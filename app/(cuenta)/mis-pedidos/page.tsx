import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, ShoppingBag, Truck } from "lucide-react";
import { AccountHeading } from "@/components/customer/account-heading";
import { OrderList } from "@/components/customer/order-list";
import { Button } from "@/components/ui/button";
import { getCustomerOrders } from "@/lib/customers/repository";
import { formatDate } from "@/lib/customers/model";
import { listCustomerPublicOrders } from "@/lib/public-orders/service";
import { fulfillmentLabel, publicStatusLabel } from "@/lib/public-orders/model";
import { requireCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Mis pedidos | La Rosinelda" };

export default async function OrdersPage() {
  const customer = await requireCustomer();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar los pedidos.");
  const [orders, publicOrders] = await Promise.all([
    getCustomerOrders(db, customer.id, 50),
    listCustomerPublicOrders(db, customer.id),
  ]);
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

    {publicOrders.length > 0 && <section className="customer-section" aria-labelledby="online-orders-title">
      <div className="account-section-heading">
        <div><h2 id="online-orders-title">Pedidos en línea</h2><p>Solicitudes realizadas desde la tienda pública y su estado actual.</p></div>
      </div>
      <ul className="customer-orders">
        {publicOrders.map((order) => <li className={"customer-order status-" + order.status} key={order.id}>
          <div className="customer-order-top">
            <div>
              <p className="customer-order-label">{order.code}</p>
              <p className="customer-order-date">{formatDate(order.createdAt)} · {order.customerName}</p>
            </div>
            <span className={"status-badge status-" + order.status}>{publicStatusLabel(order.status)}</span>
          </div>
          <p className="public-order-items">{order.itemsLabel}</p>
          <dl className="customer-order-meta">
            <div><dt><MapPin size={14} aria-hidden /> Sucursal</dt><dd>{order.branchName}</dd></div>
            <div><dt><Truck size={14} aria-hidden /> Entrega</dt><dd>{fulfillmentLabel(order.fulfillment)}</dd></div>
            <div><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
          </dl>
          <Link className="customer-order-link" href={"/pedido/" + order.code}>Ver seguimiento</Link>
        </li>)}
      </ul>
    </section>}
  </main>;
}
