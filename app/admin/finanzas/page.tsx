import type { Metadata } from "next";
import { FinanceDashboard } from "@/components/finance/dashboard";
import { getDatabase } from "@/lib/db/client";
import { currentPeriod } from "@/lib/finance/period";
import { getFinanceReport } from "@/lib/finance/repository";
import { requireAdmin } from "@/lib/pos/session";
import "./finance.css";

export const metadata: Metadata = { title: "Dashboard financiero | La Rosinelda" };

export default async function FinancePage() {
  const staff = await requireAdmin();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para abrir el dashboard financiero.");
  const report = await getFinanceReport(db, staff, currentPeriod());

  return <main id="contenido" tabIndex={-1} className="shell section finance-page">
    <header className="shop-intro">
      <p className="eyebrow">Administración · Demostración</p>
      <h1>Dashboard financiero</h1>
      <p className="intro">Ventas, IVA, descuentos, anulaciones, gastos, turnos y comparación entre sucursales.</p>
    </header>
    <FinanceDashboard initial={report} />
  </main>;
}
