"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/money";
import { invoiceNumber, paymentLabels, type Invoice, type StaffRole } from "@/lib/pos/model";
import { messageOf, posRequest } from "./client";

const paperSizes = { "58": "58mm 200mm", "80": "80mm 240mm", a4: "A4" };
export type InvoicePaper = keyof typeof paperSizes;

export function InvoiceDocument({ initial, role, initialPaper, autoPrint }: {
  initial: Invoice; role: StaffRole; initialPaper: InvoicePaper; autoPrint: boolean;
}) {
  const [paper, setPaper] = useState(initialPaper);
  useEffect(() => {
    if (!autoPrint) return;
    const frame = requestAnimationFrame(() => window.print());
    return () => cancelAnimationFrame(frame);
  }, [autoPrint]);
  const [invoice, setInvoice] = useState(initial);
  const [reason, setReason] = useState("");
  const [key] = useState(() => globalThis.crypto?.randomUUID() ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const date = new Intl.DateTimeFormat("es-EC", { dateStyle: "long", timeStyle: "short", timeZone: "America/Guayaquil" })
    .format(new Date(invoice.issuedAt.replace(" ", "T") + "Z"));

  return <>
    <style>{`@page { size: ${paperSizes[paper]}; margin: ${paper === "a4" ? "14mm" : "3mm"}; }`}</style>
    <div className="pos-invoice-actions">
      <Button asChild variant="outline"><Link href="/caja">Volver a caja</Link></Button>
      <Button asChild variant="outline"><Link href="/caja/facturas">Historial de facturas</Link></Button>
      <label className="pos-branch">Formato de impresión
        <select value={paper} onChange={(event) => setPaper(event.target.value as InvoicePaper)}>
          <option value="58">Ticket 58 mm</option>
          <option value="80">Ticket 80 mm</option>
          <option value="a4">A4</option>
        </select>
      </label>
      <Button variant="outline" type="button" onClick={() => window.print()}><Printer size={19} aria-hidden /> Imprimir</Button>
    </div>
    <article className="pos-card invoice-document" data-paper={paper}>
      <header>
        <p className="eyebrow">La Rosinelda · Comprobante interno</p>
        <h1>Factura interna {invoiceNumber(invoice.series, invoice.number)}</h1>
        <p>{date}</p>
        <p>Sucursal: <strong>{invoice.branchName}</strong></p>
        <p>Cliente: <strong>{invoice.customer}</strong></p>
        {invoice.voidReason ? <p className="pos-error" role="status"><strong>Factura anulada</strong> · {invoice.voidReason}</p> : <p>Estado: vigente</p>}
      </header>
      <div className="invoice-table-wrap" role="region" aria-label="Detalle de la factura" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Producto</th><th scope="col">Cantidad</th><th scope="col">Precio unitario</th><th scope="col">Subtotal</th></tr></thead>
          <tbody>{invoice.lines.map((line, index) => <tr key={line.name + index}>
            <td>{line.name}</td><td>{line.quantity}</td><td>{formatPrice(line.unitPrice)}</td><td>{formatPrice(line.subtotal)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <dl className="pos-totals invoice-totals">
        <div><dt>Subtotal</dt><dd>{formatPrice(invoice.subtotal)}</dd></div>
        <div><dt>Descuento</dt><dd>{formatPrice(invoice.discount)}</dd></div>
        <div><dt>IVA ({invoice.taxBps / 100} %)</dt><dd>{formatPrice(invoice.tax)}</dd></div>
        <div className="pos-total"><dt>Total</dt><dd>{formatPrice(invoice.total)}</dd></div>
        <div><dt>Forma de pago</dt><dd>{paymentLabels[invoice.method]}</dd></div>
        {invoice.tendered !== null && <div><dt>Efectivo recibido</dt><dd>{formatPrice(invoice.tendered)}</dd></div>}
        {invoice.change !== null && <div><dt>Vuelto</dt><dd>{formatPrice(invoice.change)}</dd></div>}
        {invoice.reference && <div><dt>Referencia simulada</dt><dd>{invoice.reference}</dd></div>}
      </dl>
    </article>
    {role === "admin" && !invoice.voidReason && <form className="pos-card pos-void" onSubmit={async (event) => {
      event.preventDefault();
      if (pending) return;
      setPending(true);
      setError("");
      try {
        const requestKey = key || crypto.randomUUID();
        await posRequest("", { action: "void", invoiceId: invoice.id, key: requestKey, reason });
        const updated = await posRequest<{ invoice: Invoice }>("?factura=" + encodeURIComponent(invoice.id));
        setInvoice(updated.invoice);
      } catch (failure) {
        setError(messageOf(failure));
      } finally { setPending(false); }
    }}>
      <h2>Anular factura</h2>
      <label htmlFor="void-reason">Motivo de anulación</label>
      <textarea id="void-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={200} required disabled={pending} />
      <Button type="submit" variant="outline" disabled={pending || reason.trim().length < 3}>Confirmar anulación</Button>
      {error && <p role="alert" className="pos-error">{error}</p>}
    </form>}
  </>;
}
