import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock3, MapPin, ReceiptText, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDatabase } from "@/lib/db/client";
import { formatDate } from "@/lib/customers/model";
import { fulfillmentLabel, publicStatusLabel, validPublicOrderCode } from "@/lib/public-orders/model";
import { getPublicOrderByCode } from "@/lib/public-orders/service";
import { formatPrice } from "@/lib/money";
import "../../checkout/checkout.css";
import "./tracking.css";

export const metadata: Metadata = { title: "Seguimiento de pedido | La Rosinelda" };

const eventLabels: Record<string, string> = {
  created: "Pedido registrado",
  payment: "Pago simulado",
  confirmed: "Pedido confirmado",
  preparing: "En preparación",
  ready: "Listo para retirar",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

export default async function TrackingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!validPublicOrderCode(code)) notFound();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar el pedido.");
  const order = await getPublicOrderByCode(db, code);
  if (!order) notFound();

  return <main id="contenido" tabIndex={-1} className="shell section tracking-page">
    <header className="tracking-header">
      <div>
        <p className="eyebrow"><ReceiptText size={15} aria-hidden /> Pedido de demostración</p>
        <h1>{order.code}</h1>
        <p>{publicStatusLabel(order.status)} · {formatDate(order.createdAt)}</p>
      </div>
      <span className={"status-badge status-" + order.status}>{publicStatusLabel(order.status)}</span>
    </header>

    {order.status === "cancelled" && <div className="tracking-alert">
      <p>Este pedido fue cancelado{order.cancelReason ? ": " + order.cancelReason : "."}</p>
    </div>}

    <div className="tracking-grid">
      <section className="checkout-panel" aria-labelledby="tracking-items">
        <h2 id="tracking-items">Productos</h2>
        <ul className="checkout-lines">
          {order.lines.map((line, index) => <li key={index}>
            <div><strong>{line.name}</strong><p>×{line.quantity}</p></div>
            <span>{formatPrice(line.subtotal)}</span>
          </li>)}
        </ul>
        <dl>
          <div className="summary-row"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
          <div className="summary-row"><dt>IVA ({order.taxBps / 100} %)</dt><dd>{formatPrice(order.tax)}</dd></div>
          <div className="summary-row summary-total"><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
        </dl>
        <p className="checkout-legal">Comprobante interno de demostración. No es una factura tributaria del SRI.</p>
      </section>

      <aside className="checkout-panel" aria-labelledby="tracking-detail">
        <h2 id="tracking-detail">Detalle</h2>
        <dl className="tracking-details">
          <div><dt><MapPin size={15} aria-hidden /> Sucursal</dt><dd>{order.branchName}</dd></div>
          <div><dt><Truck size={15} aria-hidden /> Entrega</dt><dd>{fulfillmentLabel(order.fulfillment)}</dd></div>
          {order.deliveryNote && <div><dt>Referencia</dt><dd>{order.deliveryNote}</dd></div>}
          <div><dt>Cliente</dt><dd>{order.customerName}</dd></div>
          <div><dt>Pago</dt><dd>{order.paymentMethod === "card" ? "Tarjeta simulada aprobada" : "Pago al retirar"}</dd></div>
        </dl>

        <h3 className="tracking-events-title"><Clock3 size={17} aria-hidden /> Historial</h3>
        <ol className="tracking-events">
          {order.events.map((event) => <li key={event.id}>
            <span className="tracking-dot" aria-hidden><CheckCircle2 size={15} /></span>
            <div><strong>{eventLabels[event.eventType] ?? event.eventType}</strong><p>{formatDate(event.createdAt)}{event.note ? " · " + event.note : ""}</p></div>
          </li>)}
        </ol>
        <div className="button-row">
          <Button asChild variant="outline"><Link href="/catalogo">Seguir comprando</Link></Button>
          <Button asChild><Link href="/mis-pedidos">Mis pedidos</Link></Button>
        </div>
      </aside>
    </div>
  </main>;
}
