import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleAlert, Gift, ReceiptText, Wallet } from "lucide-react";
import { AccountHeading } from "@/components/customer/account-heading";
import { formatDate, orderPointsLabel, orderStatusLabel, paymentMethodLabel, validId } from "@/lib/customers/model";
import { getCustomerOrder } from "@/lib/customers/repository";
import { requireCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Detalle de compra | La Rosinelda" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const customer = await requireCustomer();
  const { id } = await params;
  if (!validId(id)) notFound();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar la compra.");
  const order = await getCustomerOrder(db, customer.id, id);
  if (!order) notFound();

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <AccountHeading customer={customer} title="Detalle de compra"
      description="Consulta los productos, el pago simulado y los sellos generados por esta compra." />

    <p className="customer-back"><Link className="text-link" href="/mis-pedidos"><ArrowLeft size={15} aria-hidden /> Volver a mis pedidos</Link></p>

    {order.status === "void" && <div className="customer-celebration is-warning" role="note">
      <CircleAlert size={22} aria-hidden />
      <p>Esta compra fue anulada. Los sellos se revirtieron{order.voidReason ? ": " + order.voidReason : "."}</p>
    </div>}

    <div className="customer-detail-heading">
      <div>
        <p className="eyebrow"><ReceiptText size={15} aria-hidden /> Factura interna de demostración</p>
        <h2>{order.invoice ?? "Pedido sin factura"}</h2>
        <p>{formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? "producto" : "productos"}</p>
      </div>
      <span className={"status-badge status-" + order.status}>{orderStatusLabel(order.status)}</span>
    </div>

    <div className="customer-detail-grid">
      <section className="account-panel" aria-labelledby="detail-lines-title">
        <h2 id="detail-lines-title">Productos</h2>
        <div className="customer-table-scroll">
          <table className="customer-detail-lines">
            <thead><tr><th scope="col">Producto</th><th scope="col">Cant.</th><th scope="col">Precio</th><th scope="col">Subtotal</th></tr></thead>
            <tbody>{order.lines.map((line, index) => <tr key={index}>
              <td>{line.name}</td>
              <td>{line.quantity}</td>
              <td>{formatPrice(line.unitPrice)}</td>
              <td>{formatPrice(line.subtotal)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="customer-detail-note">Comprobante interno de demostración. No es una factura tributaria del SRI.</p>
      </section>

      <aside className="account-panel" aria-labelledby="detail-summary-title">
        <h2 id="detail-summary-title">Resumen</h2>
        <dl className="account-details">
          <div><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
          <div><dt>Descuento</dt><dd>{formatPrice(order.discount)}</dd></div>
          <div><dt>IVA ({order.taxBps / 100} %)</dt><dd>{formatPrice(order.tax)}</dd></div>
          <div className="account-total"><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
        </dl>
        {order.payment && <div className="customer-payment">
          <h3><Wallet size={17} aria-hidden /> Pago simulado</h3>
          <p>{paymentMethodLabel(order.payment.method)} · {formatPrice(order.payment.amount)}</p>
          {order.payment.tendered !== null && <p>Recibido: {formatPrice(order.payment.tendered)}</p>}
          {order.payment.change !== null && <p>Vuelto: {formatPrice(order.payment.change)}</p>}
        </div>}
        <div className="customer-points">
          <Gift size={18} aria-hidden />
          <p>{order.status === "void" ? "Sellos revertidos por la anulación." : orderPointsLabel(order.points)}</p>
        </div>
      </aside>
    </div>
  </main>;
}
