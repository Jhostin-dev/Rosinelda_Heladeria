"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RefreshCw, Search, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/money";
import { parseCheckout, paymentLabels, toCents, totals, type Checkout, type CustomerChoice, type Method, type Payment, type PosMember, type PosView, type SaleResult } from "@/lib/pos/model";
import { messageOf, posRequest, PosRequestError } from "./client";
import { useRouter } from "next/navigation";

const checkoutStorage = "rosinelda-awaiting-checkout";

function searchText(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es").trim();
}

function recoverCheckout() {
  try {
    const raw = sessionStorage.getItem(checkoutStorage);
    return raw ? parseCheckout(JSON.parse(raw)) : null;
  } catch { return null; }
}

export function PosCheckout() {
  const router = useRouter();
  const [productQuery, setProductQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.altKey || event.ctrlKey || event.metaKey || event.isComposing
        || (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [contenteditable]"))
        || !search.current) return;
      event.preventDefault();
      search.current.focus();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);
  const [view, setView] = useState<PosView | null>(null);
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("");
  const [discount, setDiscount] = useState("0");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [scenario, setScenario] = useState<"approve" | "decline">("approve");
  const [customer, setCustomer] = useState<CustomerChoice>("final");
  const [confirmedMember, setConfirmedMember] = useState("");
  const [lookupBy, setLookupBy] = useState<"membership" | "identity">("membership");
  const [memberCode, setMemberCode] = useState("");
  const [member, setMember] = useState<PosMember | null>(null);
  const [memberError, setMemberError] = useState("");
  const [memberBusy, setMemberBusy] = useState(false);
  const [method, setMethod] = useState<Method>("cash");
  const [result, setResult] = useState<SaleResult | null>(null);
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState<Checkout | null>(null);

  async function refresh(branchId?: string) {
    try {
      setView(await posRequest<PosView>(branchId ? "?branchId=" + encodeURIComponent(branchId) : ""));
      setLocked(false);
    } catch (failure) {
      if (failure instanceof PosRequestError && failure.status === 401) {
        setView(null);
        setLocked(true);
      } else {
        setError(messageOf(failure));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initial = setTimeout(() => {
      setUnconfirmed(recoverCheckout());
      void refresh();
    }, 0);
    return () => clearTimeout(initial);
  }, []);

  function quantity(id: string, delta: number) {
    setCart((current) => ({ ...current, [id]: Math.max(0, Math.min(99, (current[id] ?? 0) + delta)) }));
  }

  async function changeBranch(branchId: string) {
    setBusy(true);
    setError("");
    setMember(null);
    setMemberCode("");
    setMemberError("");
    setCategory("");
    try {
      await refresh(branchId);
    } finally {
      setBusy(false);
    }
  }

  async function lookupMember() {
    setMemberError("");
    setMember(null);
    setConfirmedMember("");
    const code = memberCode.trim().toUpperCase();
    if (!(lookupBy === "identity" ? /^[0-9]{10}$/.test(code) : /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/.test(code))) {
      setMemberError("Revisa el identificador de la membresía.");
      return;
    }
    setMemberBusy(true);
    try {
      const data = await posRequest<{ member: PosMember }>("", lookupBy === "identity"
        ? { action: "member-lookup", identity: code, branchId: view?.branchId }
        : { action: "member-lookup", memberCode: code, branchId: view?.branchId });
      setMember(data.member);
      setLookupBy("membership");
      setMemberCode(data.member.accountCode);
    } catch (failure) {
      setMemberError(messageOf(failure));
    } finally {
      setMemberBusy(false);
    }
  }

  async function send(sale: Checkout) {
    setBusy(true);
    setResult(null);
    setError("");
    setUnconfirmed(sale);
    sessionStorage.setItem(checkoutStorage, JSON.stringify(sale));
    try {
      const decision = await posRequest<SaleResult>("", { action: "checkout", ...sale });
      sessionStorage.removeItem(checkoutStorage);
      setUnconfirmed(null);
      setResult(decision);
      if (decision.status === "approved") {
        setCart({});
        setDiscount("0");
        setTendered("");
        setReference("");
        setCustomer("final");
        setMemberCode("");
        setMember(null);
        setMemberError("");
      }
      await refresh(view?.branchId);
    } catch (failure) {
      if (failure instanceof PosRequestError && failure.status < 500 && failure.status !== 401) {
        sessionStorage.removeItem(checkoutStorage);
        setUnconfirmed(null);
      }
      if (failure instanceof PosRequestError && failure.status === 401) {
        setView(null);
        setLocked(true);
      }
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status" className="catalog-status">Cargando caja…</p>;

  if (!view) return <section className="pos-login order-summary">
    <h2>{locked ? "Acceso del personal" : "Caja no disponible"}</h2>
    {locked && <form onSubmit={async (event) => {
      event.preventDefault();
      setError("");
      setBusy(true);
      try {
        await posRequest("", { action: "login", code });
        router.refresh();
        setCode("");
        await refresh();
      } catch (failure) {
        setError(messageOf(failure));
      } finally { setBusy(false); }
    }}>
      <label htmlFor="pos-code">Código de caja</label>
      <input id="pos-code" autoComplete="current-password" type="password" value={code} onChange={(event) => setCode(event.target.value)} required />
      <Button type="submit" disabled={busy}>Abrir caja</Button>
    </form>}
    {error && <p role="alert" className="pos-error">{error}</p>}
    {!locked && <Button type="button" onClick={() => void refresh()}>Reintentar</Button>}
  </section>;

  const visibleProducts = view.products.filter((product) => {
    const matchesText = searchText(product.name).includes(searchText(productQuery))
      || searchText(product.categoryName).includes(searchText(productQuery));
    return matchesText && (!category || product.categoryId === category);
  });
  const lines = view.products.filter((product) => cart[product.id]).map((product) => ({ ...product, quantity: cart[product.id] }));
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const discountCents = toCents(discount || "0");
  const validDiscount = discountCents !== null && discountCents <= subtotal;
  const amount = totals(subtotal, validDiscount ? discountCents : 0, view.taxBps);
  const cash = toCents(tendered);
  const memberReady = customer !== "member"
    || Boolean(member && confirmedMember === view.branchId + ":" + member.accountCode && member.accountCode === memberCode.trim().toUpperCase());
  const canPay = lines.length > 0 && validDiscount && memberReady && (method !== "cash" || cash !== null)
    && (method !== "transfer" || /^[A-Za-z][A-Za-z0-9-]{5,31}$/.test(reference.trim()));

  return <>
    <div className="pos-toolbar">
      <span>{view.role === "admin" ? "Administración" : "Cajero"} · {view.branchName} · Pagos de demostración</span>
      <div>
        {view.branches.length > 1 && <label className="pos-branch">Sucursal
          <select value={view.branchId} onChange={(event) => void changeBranch(event.target.value)} disabled={busy}>
            {view.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
          </select>
        </label>}
        <Button type="button" variant="outline" onClick={() => { setError(""); void refresh(view.branchId); }} disabled={busy}>
          <RefreshCw size={16} aria-hidden /> Actualizar
        </Button>
      </div>
    </div>
    <div className="pos-grid">
      <section aria-labelledby="pos-products-title" className="pos-card">
        <h2 id="pos-products-title">Productos</h2>
        <div className="pos-catalog-filters">
          <label className="pos-catalog-search">Buscar producto
            <span><Search size={18} aria-hidden /><input ref={search} type="search" aria-keyshortcuts="/" value={productQuery}
              placeholder="Nombre o categoría" onChange={(event) => setProductQuery(event.target.value)} /></span>
          </label>
          <label className="pos-category-filter">Categoría<select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">Todas las categorías</option>
            {view.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        </div>
        {visibleProducts.length ? <div className="pos-products">
          {visibleProducts.map((product) => <Button key={product.id} className="pos-product" variant="outline" type="button"
            disabled={busy || Boolean(unconfirmed)} onClick={() => quantity(product.id, 1)} aria-label={"Agregar " + product.name}>
            <span>{product.name}</span><strong>{formatPrice(product.price)}</strong><Plus size={20} aria-hidden />
            {Boolean(cart[product.id]) && <small className="pos-product-count">{cart[product.id]} en venta</small>}
          </Button>)}
        </div> : <p className="pos-empty" role="status">{view.products.length ? "No hay productos que coincidan con la búsqueda." : "El catálogo no tiene productos publicados."}</p>}
      </section>

      <section className="pos-card pos-payment" aria-labelledby="pos-items-title">
        <h2 id="pos-items-title"><ShoppingBag aria-hidden size={22} /> Venta actual</h2>
        {!!lines.length && <ul className="pos-lines">{lines.map((line) => <li key={line.id}>
          <div><strong>{line.name}</strong><p>{formatPrice(line.price * line.quantity)}</p></div>
          <div className="pos-stepper">
            <Button type="button" variant="icon" aria-label={"Quitar una unidad de " + line.name} disabled={busy || Boolean(unconfirmed)}
              onClick={() => quantity(line.id, -1)}><Minus size={17} aria-hidden /></Button>
            <input aria-label={"Cantidad de " + line.name} type="number" min={1} max={99} step={1} value={line.quantity}
              disabled={busy || Boolean(unconfirmed)} onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isInteger(next) && next > 0) quantity(line.id, Math.min(next, 99) - line.quantity);
              }} />
            <Button type="button" variant="icon" aria-label={"Agregar una unidad de " + line.name}
              disabled={busy || Boolean(unconfirmed) || line.quantity >= 99} onClick={() => quantity(line.id, 1)}><Plus size={17} aria-hidden /></Button>
          </div>
        </li>)}</ul>}
        {!lines.length && <p className="pos-empty">Selecciona un producto para iniciar la venta.</p>}

        <form onSubmit={(event) => {
          event.preventDefault();
          if (unconfirmed) { void send(unconfirmed); return; }
          if (!canPay) return;
          const payment: Payment = method === "cash" ? { method, tendered: cash! }
            : method === "card" ? { method, scenario } : { method, reference: reference.trim().toUpperCase() };
          void send({ key: crypto.randomUUID(), lines: lines.map(({ id, quantity }) => ({ id, quantity })),
            discount: amount.discount, expectedTotal: amount.total, customer,
            branchId: view.branchId,
            ...(customer === "member" ? { customerCode: memberCode.trim().toUpperCase() } : {}), payment });
        }}>
          <fieldset className="pos-fields" disabled={busy || Boolean(unconfirmed)}>
            <label>Cliente<select aria-label="Cliente" value={customer} onChange={(event) => {
              const next = event.target.value as CustomerChoice;
              setCustomer(next);
              setMember(null);
              setMemberError("");
              if (next !== "member") setMemberCode("");
            }}>
              <option value="final">Consumidor final</option>
              <option value="member">Cliente del club</option>
              <option value="demo">Cliente ficticio</option>
            </select></label>
            {customer === "member" && <div className="pos-member">
              <label>Buscar por<select value={lookupBy} onChange={(e) => { setLookupBy(e.target.value === "identity" ? "identity" : "membership"); setMemberCode(""); setMember(null); setConfirmedMember(""); }}><option value="membership">Código de membresía</option><option value="identity">Cédula</option></select></label>
              <label>{lookupBy === "identity" ? "Cédula" : "Código de membresía"}<input value={memberCode} maxLength={24} placeholder="ROS-XXXXXX o 10 dígitos"
                onChange={(event) => { setMemberCode(event.target.value.toUpperCase()); setMember(null); setMemberError(""); }} /></label>
              {member && <label className="pos-member-confirm"><input type="checkbox" checked={confirmedMember === view.branchId + ":" + member.accountCode && memberCode === member.accountCode} onChange={(e) => setConfirmedMember(e.target.checked ? view.branchId + ":" + member.accountCode : "")} /> Confirmé la membresía con el cliente</label>}
              <Button type="button" variant="outline" disabled={memberBusy} onClick={() => void lookupMember()}>
                {memberBusy ? "Consultando…" : "Consultar"}
              </Button>
              {member && <p className="pos-member-info" role="status">
                <strong>{member.name}</strong>
                <span>{member.points} {member.points === 1 ? "sello" : "sellos"}</span>
                <span>{member.freeRewards} {member.freeRewards === 1 ? "recompensa" : "recompensas"}</span>
              </p>}
              {memberError && <p className="pos-error">{memberError}</p>}
            </div>}
            <label>Descuento en USD<input inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label>
            {!validDiscount && <p className="pos-error">El descuento debe estar entre cero y el subtotal.</p>}
            <label>Forma de pago<select aria-label="Forma de pago" value={method} onChange={(event) => setMethod(event.target.value as Method)}>
              {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            {method === "cash" && <label>Efectivo recibido en USD<input inputMode="decimal" value={tendered}
              onChange={(event) => setTendered(event.target.value)} /></label>}
            {method === "card" && <label>Resultado de prueba<select aria-label="Resultado de prueba" value={scenario} onChange={(event) => setScenario(event.target.value as "approve" | "decline")}>
              <option value="approve">Aprobar tarjeta</option><option value="decline">Rechazar tarjeta</option>
            </select></label>}
            {method === "transfer" && <label>Referencia de transferencia<input value={reference} maxLength={32} placeholder="REF-0001"
              onChange={(event) => setReference(event.target.value)} /></label>}
          </fieldset>
          <dl className="pos-totals">
            <div><dt>Subtotal</dt><dd>{formatPrice(amount.subtotal)}</dd></div>
            <div><dt>Descuento</dt><dd>{formatPrice(amount.discount)}</dd></div>
            <div><dt>IVA ({amount.taxBps / 100} %)</dt><dd>{formatPrice(amount.tax)}</dd></div>
            <div className="pos-total"><dt>Total</dt><dd>{formatPrice(amount.total)}</dd></div>
            {method === "cash" && cash !== null && cash >= amount.total && <div><dt>Vuelto</dt><dd>{formatPrice(cash - amount.total)}</dd></div>}
          </dl>
          <Button type="submit" className="pos-submit" disabled={busy || (!unconfirmed && !canPay)}>
            {busy ? "Procesando…" : unconfirmed ? "Reintentar cobro" : "Cobrar venta"}
          </Button>
        </form>

        {unconfirmed && !busy && <p className="pos-error">Hay un cobro pendiente de confirmación. Reinténtalo para consultar su resultado.</p>}
        {error && <p role="alert" className="pos-error">{error}</p>}
        {result && <div role="status" className={result.status === "approved" ? "pos-approved" : "pos-error"}>
          {result.status === "approved" ? <>Venta aprobada. <Link className="text-link" href={"/caja/facturas/" + result.invoiceId}>Ver factura</Link>{" · "}<Link className="text-link" href={"/caja/facturas/" + result.invoiceId + "?formato=80&imprimir=1"}>Imprimir ticket</Link>{" · "}<button type="button" className="text-link" onClick={() => setResult(null)}>Nueva venta</button></>
            : <>Pago rechazado. {result.reason}</>}
        </div>}
      </section>
    </div>

  </>;
}
