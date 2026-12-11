"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { maxQuantity } from "@/lib/builder/model";
import { validQuantity, type Cart, type CartLine, type CartMutation } from "@/lib/cart/model";
import { formatPrice } from "@/lib/money";
import { readCart, mutateCart } from "./cart-client";
import { ShopNotice } from "./notice";

function LineControls({ item, pending, onChange }: {
  item: CartLine;
  pending: boolean;
  onChange: (mutation: CartMutation) => void;
}) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const count = Number(quantity);
  return <div className="cart-actions">
    <form onSubmit={(event) => {
      event.preventDefault();
      if (validQuantity(count) && count !== item.quantity) onChange({ action: "set-quantity", key: item.key, quantity: count });
    }}>
      <label className="quantity-field">
        <span>Cantidad<span className="sr-only"> de {item.name} ({item.description})</span></span>
        <input type="number" min={1} max={maxQuantity} step={1} required value={quantity}
          onChange={(event) => setQuantity(event.target.value)} disabled={pending} />
      </label>
      <Button variant="outline" type="submit" disabled={pending || !validQuantity(count) || count === item.quantity}>Actualizar</Button>
    </form>
    <Button type="button" variant="outline" disabled={pending} aria-label={"Eliminar " + item.name + " " + item.description}
      onClick={() => onChange({ action: "remove", key: item.key })}>Eliminar</Button>
  </div>;
}

export function CartView() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    readCart(controller.signal).then(setCart).catch(() => {
      if (!controller.signal.aborted) setError("No pudimos cargar el carrito. Actualiza la página para volver a intentarlo.");
    });
    return () => controller.abort();
  }, []);

  async function change(mutation: CartMutation) {
    setPending(true);
    setError("");
    setStatus("");
    try {
      setCart(await mutateCart(mutation));
      setStatus(mutation.action === "remove" ? "Ítem eliminado." : "Cantidad actualizada.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos actualizar el carrito.");
    } finally {
      setPending(false);
    }
  }

  if (!cart && error) return <ShopNotice title="El carrito no está disponible">{error}</ShopNotice>;
  if (!cart) return <p className="catalog-status" role="status">Cargando carrito…</p>;

  return <>
    <p role="status" className="cart-feedback">{status}</p>
    {error && <p role="alert" className="cart-feedback">{error}</p>}
    {cart.items.length === 0 ? <>
      <ShopNotice title="Tu carrito está vacío">Agrega un helado del catálogo o prepara una combinación.</ShopNotice>
      <div className="button-row">
        <Button asChild><Link href="/catalogo">Ver catálogo</Link></Button>
        <Button asChild variant="outline"><Link href="/constructor">Crea tu helado</Link></Button>
      </div>
    </> : <div className="cart-layout">
      <ul className="cart-lines">
        {cart.items.map((item) => <li className="cart-line" key={item.key}>
          <div className="cart-line-heading">
            <div>
              <h2>{item.name}</h2>
              <p>{item.description}</p>
              {item.demo && <span className="demo-label">Demostración</span>}
            </div>
            <strong>{formatPrice(item.unitPriceInCents * item.quantity)}</strong>
          </div>
          <p>{formatPrice(item.unitPriceInCents)} por unidad</p>
          <LineControls key={item.quantity} item={item} pending={pending} onChange={change} />
        </li>)}
      </ul>
      <section className="order-summary" aria-labelledby="cart-summary-title">
        <h2 id="cart-summary-title">Resumen del carrito</h2>
        <dl>
          <div className="summary-row"><dt>Subtotal</dt><dd>{formatPrice(cart.subtotal)}</dd></div>
          <div className="summary-row"><dt>IVA ({cart.taxBps / 100} %)</dt><dd>{formatPrice(cart.tax)}</dd></div>
          <div className="summary-row summary-total"><dt>Total</dt><dd>{formatPrice(cart.total)}</dd></div>
        </dl>
        <Button asChild><Link href="/checkout">Continuar al checkout</Link></Button>
      </section>
    </div>}
  </>;
}
