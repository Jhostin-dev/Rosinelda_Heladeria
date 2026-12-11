"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, ShieldCheck, Truck } from "lucide-react";
import { ShopNotice } from "@/components/shop/notice";
import { Button } from "@/components/ui/button";
import { CART_UPDATED_EVENT, readCart } from "@/components/shop/cart-client";
import type { Cart } from "@/lib/cart/model";
import { formatPrice } from "@/lib/money";
import type { PublicFulfillment, PublicPaymentMethod } from "@/lib/public-orders/model";

type CheckoutFormProps = {
  branches: { id: string; code: string; name: string }[];
  customer: { name: string; email: string } | null;
};

export function CheckoutForm({ branches, customer }: CheckoutFormProps) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [fulfillment, setFulfillment] = useState<PublicFulfillment>("pickup");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PublicPaymentMethod>("card");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    readCart(controller.signal).then(setCart).catch(() => {
      if (!controller.signal.aborted) setError("No pudimos cargar el carrito. Actualiza la página.");
    });
    return () => controller.abort();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart || !cart.items.length) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: crypto.randomUUID(),
          branchId,
          fulfillment,
          deliveryNote: fulfillment === "delivery" ? deliveryNote : undefined,
          paymentMethod,
          expectedTotal: cart.total,
          guestName: customer ? undefined : guestName,
          guestEmail: customer ? undefined : guestEmail,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos registrar el pedido.");
      window.dispatchEvent(new CustomEvent<Cart>(CART_UPDATED_EVENT, {
        detail: { items: [], subtotal: 0, tax: 0, total: 0, taxBps: cart.taxBps },
      }));
      router.push("/pedido/" + data.order.code);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos registrar el pedido.");
    } finally {
      setBusy(false);
    }
  }

  if (!cart && !error) return <p className="catalog-status" role="status">Cargando tu pedido…</p>;
  if (!cart) return <ShopNotice title="No pudimos abrir el checkout">{error}</ShopNotice>;
  if (!cart.items.length) return <>
    <ShopNotice title="Tu carrito está vacío">Agrega un helado antes de continuar al checkout.</ShopNotice>
    <div className="button-row">
      <Button asChild><Link href="/catalogo">Ver catálogo</Link></Button>
      <Button asChild variant="outline"><Link href="/constructor">Crear mi helado</Link></Button>
    </div>
  </>;

  return <form className="checkout-form" onSubmit={submit}>
    <div className="checkout-layout">
      <div className="checkout-main">
        <section className="checkout-panel" aria-labelledby="checkout-identity">
          <h2 id="checkout-identity">1. ¿Quién recibe el pedido?</h2>
          {customer ? <div className="checkout-account">
            <ShieldCheck size={20} aria-hidden />
            <div><strong>{customer.name}</strong><p>{customer.email}</p></div>
          </div> : <div className="checkout-fields">
            <label>Nombre de contacto<input value={guestName} onChange={(event) => setGuestName(event.target.value)} minLength={2} maxLength={80} required /></label>
            <label>Correo de contacto (opcional)<input type="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} maxLength={254} /></label>
            <p className="checkout-hint">Puedes comprar como invitado. Usa datos ficticios para la demostración.</p>
          </div>}
        </section>

        <section className="checkout-panel" aria-labelledby="checkout-branch">
          <h2 id="checkout-branch">2. Sucursal y entrega</h2>
          <div className="checkout-fields">
            <label><MapPin size={16} aria-hidden /> Sucursal
              <select value={branchId} onChange={(event) => setBranchId(event.target.value)} required>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
              </select>
            </label>
            <label><Truck size={16} aria-hidden /> Modalidad
              <select value={fulfillment} onChange={(event) => setFulfillment(event.target.value as PublicFulfillment)}>
                <option value="pickup">Retiro en local</option>
                <option value="delivery">Entrega a domicilio (demostración)</option>
              </select>
            </label>
            {fulfillment === "delivery" && <label>Dirección o referencia
              <input value={deliveryNote} onChange={(event) => setDeliveryNote(event.target.value)} minLength={8} maxLength={200} required />
            </label>}
          </div>
        </section>

        <section className="checkout-panel" aria-labelledby="checkout-payment">
          <h2 id="checkout-payment">3. Pago simulado</h2>
          <div className="checkout-fields">
            <label>Forma de pago
              <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PublicPaymentMethod)}>
                <option value="card">Tarjeta simulada aprobada</option>
                <option value="cash">Pago al retirar</option>
              </select>
            </label>
            <p className="checkout-hint">No se cobra dinero real ni se solicitan datos de tarjeta. El pago es de demostración.</p>
          </div>
        </section>
      </div>

      <aside className="checkout-summary" aria-labelledby="checkout-summary-title">
        <h2 id="checkout-summary-title">Tu pedido</h2>
        <ul className="checkout-lines">
          {cart.items.map((item) => <li key={item.key}>
            <div><strong>{item.name}</strong><p>{item.description} · ×{item.quantity}</p></div>
            <span>{formatPrice(item.unitPriceInCents * item.quantity)}</span>
          </li>)}
        </ul>
        <dl>
          <div className="summary-row"><dt>Subtotal</dt><dd>{formatPrice(cart.subtotal)}</dd></div>
          <div className="summary-row"><dt>IVA ({cart.taxBps / 100} %)</dt><dd>{formatPrice(cart.tax)}</dd></div>
          <div className="summary-row summary-total"><dt>Total</dt><dd>{formatPrice(cart.total)}</dd></div>
        </dl>
        <Button type="submit" disabled={busy || !branches.length}>
          {busy ? "Registrando pedido…" : "Confirmar pedido"}
        </Button>
        <Link className="text-link checkout-back" href="/carrito">Volver al carrito</Link>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <p className="checkout-legal">Pedido de demostración. El local confirmará disponibilidad y preparación.</p>
      </aside>
    </div>
  </form>;
}
