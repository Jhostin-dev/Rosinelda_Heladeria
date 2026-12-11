import Link from "next/link";
import { ArrowRight, ReceiptText } from "lucide-react";
import { formatPrice } from "@/lib/money";
import { formatDate, orderPointsLabel, orderStatusLabel, type CustomerOrder } from "@/lib/customers/model";

export function OrderList({ orders }: { orders: CustomerOrder[] }) {
  if (!orders.length) return <div className="catalog-status">
    <span className="catalog-icon"><ReceiptText size={30} strokeWidth={1.6} aria-hidden /></span>
    <div>
      <h3>Todavía no tienes compras registradas</h3>
      <p>Cuando el cajero asocie una venta a tu código de membresía, aparecerá aquí. <Link className="text-link" href="/catalogo">Explorar el catálogo</Link></p>
    </div>
  </div>;

  return <ul className="customer-orders">
    {orders.map((order) => <li className={"customer-order status-" + order.status} key={order.id}>
      <div className="customer-order-top">
        <div>
          <p className="customer-order-label">{order.invoice ?? "Pedido sin factura"}</p>
          <p className="customer-order-date">{formatDate(order.createdAt)}</p>
        </div>
        <span className={"status-badge status-" + order.status}>{orderStatusLabel(order.status)}</span>
      </div>
      <dl className="customer-order-meta">
        <div><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div>
        <div><dt>Productos</dt><dd>{order.units} {order.units === 1 ? "unidad" : "unidades"}</dd></div>
        <div><dt>Club</dt><dd>{orderPointsLabel(order.points)}</dd></div>
      </dl>
      <Link className="customer-order-link" href={"/mis-pedidos/" + order.id}>
        Ver detalle <ArrowRight size={16} aria-hidden />
      </Link>
    </li>)}
  </ul>;
}
