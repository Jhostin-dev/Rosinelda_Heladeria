"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3, MapPin, RefreshCw, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { formatPrice } from "@/lib/money";
import { fulfillmentLabel, publicStatusLabel, type PublicOrderSummary } from "@/lib/public-orders/model";
import type { StaffRole } from "@/lib/pos/model";

type Column = { status: PublicOrderSummary["status"]; title: string; action?: { action: string; label: string } };

const adminColumns: Column[] = [
  { status: "pending", title: "Pendientes de confirmar", action: { action: "confirm", label: "Confirmar pedido" } },
  { status: "confirmed", title: "Por preparar", action: { action: "preparing", label: "Iniciar preparación" } },
  { status: "preparing", title: "En preparación", action: { action: "ready", label: "Marcar listo" } },
  { status: "ready", title: "Listos para entregar", action: { action: "delivered", label: "Entregar" } },
];
const kitchenColumns: Column[] = [
  { status: "confirmed", title: "Por preparar", action: { action: "preparing", label: "Iniciar preparación" } },
  { status: "preparing", title: "En preparación", action: { action: "ready", label: "Marcar listo" } },
  { status: "ready", title: "Listos para entregar" },
];

function ageMinutes(createdAt: string) {
  const value = Date.parse(createdAt.includes("T") ? createdAt : createdAt.replace(" ", "T") + "Z");
  return Number.isFinite(value) ? Math.max(0, Math.round((Date.now() - value) / 60000)) : null;
}

export function KitchenBoard() {
  const [orders, setOrders] = useState<PublicOrderSummary[] | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/caja/pedidos", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/iniciar-sesion?next=/caja/cocina");
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "No pudimos cargar la cocina.");
      setOrders(data.orders);
      if (data.role === "admin" || data.role === "cashier" || data.role === "kitchen") setRole(data.role);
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

  const columns = role === "kitchen" ? kitchenColumns : adminColumns;
  const readOnly = role === "cashier";
  const canCancel = role === "admin";
  return <>
    <div className="pos-orders-toolbar">
      <Button type="button" variant="outline" onClick={() => void load()}><RefreshCw size={16} aria-hidden /> Actualizar</Button>
      {role && role !== "kitchen" && <Button asChild variant="outline"><Link href="/caja/pedidos">Pedidos</Link></Button>}
    </div>
    {readOnly && <p className="kitchen-note" role="status">Vista de consulta. La gestión del tablero corresponde a Cocina o Administración.</p>}
    {feedback && <p className="pos-approved" role="status">{feedback}</p>}
    {error && <p className="pos-error" role="alert">{error}</p>}
    {orders === null && <p className="catalog-status" role="status">Cargando cocina.</p>}
    {orders?.length === 0 && !error && <div className="catalog-status">
      <span className="catalog-icon"><Clock3 size={30} strokeWidth={1.6} aria-hidden /></span>
      <div><h3>No hay pedidos en tus sucursales</h3><p>Los pedidos aparecerán aquí en cuanto se registren.</p></div>
    </div>}
    {!!orders?.length && <div className={role === "kitchen" ? "kitchen-board kitchen-team" : "kitchen-board"}>
      {columns.map((column) => {
        const items = orders.filter((order) => order.status === column.status);
        return <section className={"kitchen-lane status-" + column.status} key={column.status} aria-label={column.title}>
          <h2>{column.title} <span aria-label={items.length + " pedidos"}>{items.length}</span></h2>
          {items.length === 0 ? <p className="kitchen-empty">Sin pedidos</p> : <ul className="pos-order-list">
            {items.map((order) => <li key={order.id} className={"pos-order status-" + order.status}>
              <div className="pos-order-top">
                <div><p className="pos-order-code">{order.code} <span className="pos-order-origin">{order.origin === "pos" ? "Caja" : "Web"}</span></p>
                  <p>{formatDate(order.createdAt)} · {ageMinutes(order.createdAt) ?? "—"} min</p></div>
              </div>
              <p className="pos-order-items">{order.itemsLabel || order.itemCount + " productos"}</p>
              <div className="pos-order-meta">
                <span><MapPin size={15} aria-hidden /> {order.branchName}</span>
                <span><Truck size={15} aria-hidden /> {fulfillmentLabel(order.fulfillment)}</span>
                {role !== "kitchen" && <strong>{formatPrice(order.total)}</strong>}
              </div>
              <div className="pos-order-actions">
                {!readOnly && column.action && <Button type="button" disabled={Boolean(busy)}
                  onClick={() => void update(order.id, column.action!.action)}>
                  {busy === order.id + column.action.action ? "Procesando." : column.action.label}
                </Button>}
                {canCancel && order.origin !== "pos" && (order.status === "pending" || order.status === "confirmed" || order.status === "preparing")
                  && <Button type="button" variant="outline" disabled={Boolean(busy)}
                    onClick={() => void update(order.id, "cancel")}>Cancelar</Button>}
                {role !== "kitchen" && order.origin !== "pos" && <Button asChild variant="outline"><Link href={"/pedido/" + order.code}>Seguimiento</Link></Button>}
              </div>
            </li>)}
          </ul>}
        </section>;
      })}
    </div>}
  </>;
}
