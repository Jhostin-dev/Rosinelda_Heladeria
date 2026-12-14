"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3, MapPin, RefreshCw, Truck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { formatPrice } from "@/lib/money";
import { fulfillmentLabel, publicStatusLabel, type PublicOrderStatus, type PublicOrderSummary } from "@/lib/public-orders/model";

type Action = { action: string; label: string; variant?: "primary" | "outline" };

function actionsFor(status: PublicOrderStatus): Action[] {
  if (status === "pending") return [{ action: "confirm", label: "Confirmar" }, { action: "cancel", label: "Cancelar", variant: "outline" }];
  if (status === "confirmed") return [{ action: "preparing", label: "En preparación" }, { action: "cancel", label: "Cancelar", variant: "outline" }];
  if (status === "preparing") return [{ action: "ready", label: "Listo para retirar" }, { action: "cancel", label: "Cancelar", variant: "outline" }];
  if (status === "ready") return [{ action: "delivered", label: "Marcar entregado" }, { action: "cancel", label: "Cancelar", variant: "outline" }];
  return [];
}

export function PosOrders() {
  const [orders, setOrders] = useState<PublicOrderSummary[] | null>(null);
  const [origin, setOrigin] = useState("");
  const [status, setStatus] = useState("");
  const [branch, setBranch] = useState("");
  const [day, setDay] = useState("");
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/caja/pedidos", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/iniciar-sesion?next=/caja/pedidos");
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "No pudimos cargar los pedidos.");
      setAdmin(data.role === "admin");
      setOrders(data.orders);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos cargar los pedidos.");
      setOrders([]);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function update(id: string, action: string) {
    setBusy(id + action);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/caja/pedidos/" + encodeURIComponent(id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: action === "cancel" ? "Cancelado desde el panel de pedidos" : "" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos actualizar el pedido.");
      setFeedback("Pedido actualizado: " + publicStatusLabel(data.order.status));
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos actualizar el pedido.");
    } finally {
      setBusy("");
    }
  }

  const visible = orders?.filter((order) => {
    const date = new Date(order.createdAt.replace(" ", "T") + "Z");
    return (!origin || order.origin === origin) && (!branch || order.branchId === branch)
      && (!status || order.status === status)
      && (!day || date.toLocaleDateString("sv-SE", { timeZone: "America/Guayaquil" }) === day);
  });
  const branches = new Map(orders?.map((order) => [order.branchId, order.branchName]));
  const statuses: PublicOrderStatus[] = ["pending", "confirmed", "preparing", "ready", "delivered", "cancelled"];
  return <main id="contenido" tabIndex={-1} className="shell section pos-orders-page">
    <header className="shop-intro">
      <p className="eyebrow">Caja · Pedidos</p>
      <h1>Pedidos</h1>
      <p className="intro">Pedidos web y preparaciones de caja. Incluye el historial de los últimos 30 días.</p>
    </header>
    <div className="pos-orders-toolbar">
      <Button type="button" variant="outline" onClick={() => void load()}><RefreshCw size={16} aria-hidden /> Actualizar</Button>
      {admin && <Button asChild variant="outline"><Link href="/caja/cocina">Ver Cocina</Link></Button>}
      <Button asChild variant="outline"><Link href="/caja">Volver a caja</Link></Button>
    </div>

    <div className="order-filters">
      <label>Origen<select value={origin} onChange={(event) => setOrigin(event.target.value)}>
        <option value="">Todos</option><option value="web">Web</option><option value="pos">Caja</option>
      </select></label>
      <label>Estado<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">Todos</option>{statuses.map((item) => <option key={item} value={item}>{publicStatusLabel(item)}</option>)}
      </select></label>
      <label>Sucursal<select value={branch} onChange={(event) => setBranch(event.target.value)}>
        <option value="">Todas</option>{Array.from(branches, ([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Fecha<input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
    </div>
    {!!orders?.length && !visible?.length && <p role="status">Sin pedidos para estos filtros.</p>}
    {feedback && <p className="pos-approved" role="status">{feedback}</p>}
    {error && <p className="pos-error" role="alert">{error}</p>}
    {orders === null && <p className="catalog-status" role="status">Cargando pedidos…</p>}
    {orders?.length === 0 && !error && <div className="catalog-status">
      <span className="catalog-icon"><Clock3 size={30} strokeWidth={1.6} aria-hidden /></span>
      <div><h3>No hay pedidos en tus sucursales</h3><p>Cuando un cliente confirme un pedido en línea, aparecerá aquí.</p></div>
    </div>}
    {!!orders?.length && <ul className="pos-order-list">
      {visible?.map((order) => <li key={order.id} className={"pos-order status-" + order.status}>
        <div className="pos-order-top">
          <div>
            <p className="pos-order-code">{order.code} <span className="pos-order-origin">{order.origin === "pos" ? "Caja" : "Web"}</span></p>
            <p>{formatDate(order.createdAt)} · {order.customerName}</p>
          </div>
          <span className={"status-badge status-" + order.status}>{publicStatusLabel(order.status)}</span>
        </div>
        <p className="pos-order-items">{order.itemsLabel || order.itemCount + " productos"}</p>
        <div className="pos-order-meta">
          <span><MapPin size={15} aria-hidden /> {order.branchName}</span>
          <span><Truck size={15} aria-hidden /> {fulfillmentLabel(order.fulfillment)}</span>
          <span><UserRound size={15} aria-hidden /> {order.units} unidades</span>
          <span>{order.paymentLabel}</span>
          <strong>{formatPrice(order.total)}</strong>
        </div>
        <div className="pos-order-actions">
          {actionsFor(order.status).filter(({ action }) => (order.origin !== "pos" || action !== "cancel") && (admin || !["preparing", "ready"].includes(action))).map((action) => <Button key={action.action} type="button"
            variant={action.variant ?? "primary"} disabled={Boolean(busy)}
            onClick={() => void update(order.id, action.action)}>
            {busy === order.id + action.action ? "Procesando…" : action.label}
          </Button>)}
          {order.origin !== "pos" && <Button asChild variant="outline"><Link href={"/pedido/" + order.code}>Ver seguimiento</Link></Button>}
        </div>
      </li>)}
    </ul>}
  </main>;
}
