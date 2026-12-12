"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3, MapPin, RefreshCw, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { formatPrice } from "@/lib/money";
import { fulfillmentLabel, publicStatusLabel, type PublicOrderSummary } from "@/lib/public-orders/model";

const columns: { status: PublicOrderSummary["status"]; title: string; action?: { action: string; label: string } }[] = [
  { status: "pending", title: "Pendientes de confirmar", action: { action: "confirm", label: "Confirmar pedido" } },
  { status: "confirmed", title: "Por preparar", action: { action: "preparing", label: "Iniciar preparación" } },
  { status: "preparing", title: "En preparación", action: { action: "ready", label: "Marcar listo" } },
  { status: "ready", title: "Listos para entregar", action: { action: "delivered", label: "Entregar" } },
];

function ageMinutes(createdAt: string) {
  const value = Date.parse(createdAt.includes("T") ? createdAt : createdAt.replace(" ", "T") + "Z");
  return Number.isFinite(value) ? Math.max(0, Math.round((Date.now() - value) / 60000)) : null;
}

export function KitchenBoard() {
  const [orders, setOrders] = useState<PublicOrderSummary[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/caja/pedidos", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setOrders([]);
        setError("Abre una sesión de caja para operar la cocina.");
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "No pudimos cargar la cocina.");
      setOrders(data.orders);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos cargar la cocina.");
      setOrders([]);
    }
  }

  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const polling = setInterval(() => void load(), 30000);
    return () => { clearTimeout(initial); clearInterval(polling); };
  }, []);

  async function update(id: string, action: string) {
    setBusy(id + action);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/caja/pedidos/" + encodeURIComponent(id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: action === "cancel" ? "Cancelado desde la cocina" : "" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos actualizar el pedido.");
      setFeedback("Pedido " + data.order.code + ": " + publicStatusLabel(data.order.status));
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos actualizar el pedido.");
    } finally {
      setBusy("");
    }
  }

  return <>
    <div className="pos-orders-toolbar">
      <Button type="button" variant="outline" onClick={() => void load()}><RefreshCw size={16} aria-hidden /> Actualizar</Button>
      <Button asChild variant="outline"><Link href="/caja/pedidos">Pedidos en línea</Link></Button>
    </div>
    {feedback && <p className="pos-approved" role="status">{feedback}</p>}
    {error && <p className="pos-error" role="alert">{error}</p>}
    {orders === null && <p className="catalog-status" role="status">Cargando cocina.</p>}
    {orders?.length === 0 && !error && <div className="catalog-status">
      <span className="catalog-icon"><Clock3 size={30} strokeWidth={1.6} aria-hidden /></span>
      <div><h3>No hay pedidos en tus sucursales</h3><p>Los pedidos web aparecerán aquí en cuanto se registren.</p></div>
    </div>}
    {!!orders?.length && <div className="staff-admin-grid">
      {columns.map((column) => {
        const items = orders.filter((order) => order.status === column.status);
        return <section className="pos-card" key={column.status} aria-label={column.title}>
          <h2>{column.title} ({items.length})</h2>
          {items.length === 0 ? <p>Sin pedidos.</p> : <ul className="pos-order-list">
            {items.map((order) => <li key={order.id} className={"pos-order status-" + order.status}>
              <div className="pos-order-top">
                <div><p className="pos-order-code">{order.code}</p>
                  <p>{formatDate(order.createdAt)} · {ageMinutes(order.createdAt) ?? "—"} min</p></div>
                <span className={"status-badge status-" + order.status}>{publicStatusLabel(order.status)}</span>
              </div>
              <p className="pos-order-items">{order.itemsLabel || order.itemCount + " productos"}</p>
              <div className="pos-order-meta">
                <span><MapPin size={15} aria-hidden /> {order.branchName}</span>
                <span><Truck size={15} aria-hidden /> {fulfillmentLabel(order.fulfillment)}</span>
                <strong>{formatPrice(order.total)}</strong>
              </div>
              <div className="pos-order-actions">
                {column.action && <Button type="button" disabled={Boolean(busy)}
                  onClick={() => void update(order.id, column.action!.action)}>
                  {busy === order.id + column.action.action ? "Procesando." : column.action.label}
                </Button>}
                {(order.status === "pending" || order.status === "confirmed" || order.status === "preparing")
                  && <Button type="button" variant="outline" disabled={Boolean(busy)}
                    onClick={() => void update(order.id, "cancel")}>Cancelar</Button>}
                <Button asChild variant="outline"><Link href={"/pedido/" + order.code}>Seguimiento</Link></Button>
              </div>
            </li>)}
          </ul>}
        </section>;
      })}
    </div>}
  </>;
}
