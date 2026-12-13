import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { InvoiceDocument } from "@/components/pos/invoice";
import { canUseBranch } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { readInvoice } from "@/lib/pos/read";
import { validKey } from "@/lib/pos/model";
import { requireCashier } from "@/lib/pos/session";
import "../../pos.css";

export const metadata: Metadata = { title: "Factura interna | La Rosinelda" };

export default async function InvoicePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ formato?: string; imprimir?: string }>;
}) {
  const { id } = await params;
  await requireCashier("/caja/facturas/" + encodeURIComponent(id));
  const cookie = (await cookies()).get(posCookie)?.value;
  const db = getDatabase();
  const staff = db && await authenticate(db, cookie);
  if (!db || !staff) redirect("/iniciar-sesion?next=" + encodeURIComponent("/caja/facturas/" + id));
  if (!validKey(id)) notFound();
  const invoice = await readInvoice(db, id);
  if (!invoice) notFound();
  if (!await canUseBranch(db, staff, invoice.branchId)) redirect("/sucursales");
  const { formato, imprimir } = await searchParams;
  const paper = formato === "58" || formato === "80" ? formato : "a4";
  return <main id="contenido" tabIndex={-1} className="shell section pos-page invoice-page">
    <InvoiceDocument initial={invoice} role={staff.role} initialPaper={paper} autoPrint={imprimir === "1"} />
  </main>;
}
