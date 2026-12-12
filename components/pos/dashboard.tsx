"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/money";
import { paymentLabels, type Dashboard } from "@/lib/pos/model";
import { messageOf, posRequest } from "./client";

export function PosDashboard({ data }: { data: Dashboard }) {
  return <section className="pos-dashboard" aria-labelledby="pos-dashboard-title">
    <div className="pos-heading-row">
      <div><p className="eyebrow">Resumen de caja</p><h2 id="pos-dashboard-title">Resumen de ventas</h2></div>
      <div className="pos-sales-total"><strong>{formatPrice(data.total)}</strong><span>{data.count} ventas vigentes</span><span>{data.voidedCount} anulaciones hoy</span></div>
    </div>
    <div className="pos-metrics">
      <section><h3>Productos más vendidos</h3>{data.products.length ? <ul>{data.products.map((product, index) =>
        <li key={product.name + index}><span>{product.name}</span><strong>{product.quantity}</strong></li>)}</ul> : <p>Sin ventas registradas hoy.</p>}</section>
      <section><h3>Total por forma de pago</h3><ul>{Object.entries(paymentLabels).map(([method, label]) =>
        <li key={method}><span>{label}</span><strong>{formatPrice(data.methods.find((item) => item.method === method)?.total ?? 0)}</strong></li>)}</ul></section>
      <section><h3>Alertas de stock bajo</h3>{data.lowStock.length ? <ul>{data.lowStock.map((item, index) =>
        <li key={item.name + index}><span>{item.name}</span><strong>{item.stock} {item.unit}</strong></li>)}</ul> : <p>Sin alertas de stock bajo.</p>}</section>
    </div>

  </section>;
}

export function InvoiceHistory({ invoices }: { invoices: Dashboard["invoices"] }) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);
  const router = useRouter();

  return <section className="pos-dashboard" aria-label="Historial de facturas">
    <div className="pos-invoices">
      <h2>Historial y búsqueda</h2>
      <form className="pos-search" onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setSearching(true);
        try {
          const result = await posRequest<{ invoiceId: string }>("?numero=" + encodeURIComponent(query.trim()));
          router.push("/caja/facturas/" + result.invoiceId);
        } catch (failure) {
          setError(messageOf(failure));
        } finally {
          setSearching(false);
        }
      }}>
        <label htmlFor="invoice-query">Número de factura</label>
        <input id="invoice-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="DEMO-000001" required />
        <Button type="submit" variant="outline" disabled={searching}>Buscar</Button>
      </form>
      {error && <p role="alert" className="pos-error">{error}</p>}
      {invoices.length ? <ul>{invoices.map((invoice) =>
        <li key={invoice.id}><Link className="text-link" href={"/caja/facturas/" + invoice.id}>{invoice.label}</Link>
          <span>{invoice.voided ? "Anulada" : "Vigente"} · {formatPrice(invoice.total)}</span></li>)}</ul>
        : <p>Todavía no se han emitido facturas.</p>}
    </div>
  </section>;
}
