"use client";

import { useState } from "react";
import { Download, Plus, RefreshCw, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { formatPrice } from "@/lib/money";
import { toCents } from "@/lib/pos/model";
import type { FinanceReport } from "@/lib/finance/repository";
import type { ExpenseView } from "@/lib/finance/expenses";

function csvHref(report: FinanceReport, format: "csv" | "pdf") {
  const query = new URLSearchParams({ from: report.from, to: report.to, format });
  if (report.branchId) query.set("branchId", report.branchId);
  return "/api/finanzas/export?" + query.toString();
}

export function FinanceDashboard({ initial }: { initial: FinanceReport }) {
  const [report, setReport] = useState(initial);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [branchId, setBranchId] = useState(initial.branchId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [expenseBranch, setExpenseBranch] = useState(initial.branchId ?? initial.branches[0]?.id ?? "");
  const [category, setCategory] = useState("Insumos");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "transfer">("cash");
  const [expenseDate, setExpenseDate] = useState(initial.to);

  async function load(next?: { from?: string; to?: string; branchId?: string }) {
    const query = new URLSearchParams({
      from: next?.from ?? from,
      to: next?.to ?? to,
    });
    const selected = next?.branchId ?? branchId;
    if (selected) query.set("branchId", selected);
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/finanzas?" + query.toString(), { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo cargar el dashboard.");
      setReport(data);
      setFrom(data.from);
      setTo(data.to);
      setBranchId(data.branchId ?? "");
      setExpenseDate(data.to);
      setExpenseBranch(data.branchId ?? data.branches[0]?.id ?? "");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo cargar el dashboard.");
    } finally {
      setBusy(false);
    }
  }

  async function createExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = toCents(amount);
    if (cents === null || cents <= 0) {
      setError("Escribe un importe válido.");
      return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/finanzas/gastos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create", key: crypto.randomUUID(), branchId: expenseBranch,
          category, description, amount: cents, method, date: expenseDate,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo registrar el gasto.");
      setDescription("");
      setAmount("");
      setFeedback("Gasto registrado y auditado.");
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo registrar el gasto.");
    } finally {
      setBusy(false);
    }
  }

  async function voidExpense(expense: ExpenseView) {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/finanzas/gastos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "void", id: expense.id, key: crypto.randomUUID(), reason: "Anulación administrativa" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo anular el gasto.");
      setFeedback("Gasto anulado; el registro se conserva en auditoría.");
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo anular el gasto.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="finance-dashboard">
    <div className="finance-toolbar">
      <form className="finance-filters" onSubmit={(event) => { event.preventDefault(); void load(); }}>
        <label>Desde<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
        <label>Hasta<input type="date" value={to} onChange={(event) => setTo(event.target.value)} required /></label>
        <label>Sucursal<select value={branchId} onChange={(event) => { setBranchId(event.target.value); void load({ branchId: event.target.value }); }}>
          <option value="">Todas</option>
          {report.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
        </select></label>
        <Button type="submit" variant="outline" disabled={busy}><RefreshCw size={16} aria-hidden /> Actualizar</Button>
      </form>
      <div className="finance-exports">
        <Button asChild variant="outline"><a href={csvHref(report, "csv")}><Download size={16} aria-hidden /> CSV</a></Button>
        <Button asChild variant="outline"><a href={csvHref(report, "pdf")}><Download size={16} aria-hidden /> PDF</a></Button>
      </div>
    </div>

    {feedback && <p className="finance-feedback" role="status">{feedback}</p>}
    {error && <p className="finance-error" role="alert">{error}</p>}

    <section className="finance-kpis" aria-label="Indicadores financieros">
      <article><p className="eyebrow">Ventas netas</p><strong>{formatPrice(report.totals.net)}</strong><span>{report.totals.paidCount + report.totals.onlineCount} ventas válidas</span></article>
      <article><p className="eyebrow">IVA</p><strong>{formatPrice(report.totals.tax)}</strong><span>Descuentos {formatPrice(report.totals.discounts)}</span></article>
      <article><p className="eyebrow">Anulaciones</p><strong>{formatPrice(report.totals.voided)}</strong><span>{report.totals.voidCount} facturas anuladas</span></article>
      <article><p className="eyebrow">Gastos</p><strong>{formatPrice(report.totals.expenses)}</strong><span>Registro auditado</span></article>
      <article className="finance-result"><p className="eyebrow">Resultado operativo estimado</p><strong>{formatPrice(report.totals.operatingResult)}</strong><span>Ventas netas − IVA − gastos</span></article>
    </section>

    <section className="finance-payments" aria-labelledby="finance-payments-title">
      <div className="account-section-heading"><div><h2 id="finance-payments-title">Formas de pago</h2><p>Ventas pagadas y pedidos en línea válidos.</p></div></div>
      <div className="finance-payment-grid">
        <div><Wallet size={19} aria-hidden /><span>Efectivo</span><strong>{formatPrice(report.totals.payments.cash)}</strong></div>
        <div><Wallet size={19} aria-hidden /><span>Tarjeta simulada</span><strong>{formatPrice(report.totals.payments.card)}</strong></div>
        <div><Wallet size={19} aria-hidden /><span>Transferencia simulada</span><strong>{formatPrice(report.totals.payments.transfer)}</strong></div>
      </div>
    </section>

    <section className="finance-section" aria-labelledby="finance-branches-title">
      <div className="account-section-heading"><div><h2 id="finance-branches-title"><TrendingUp size={20} aria-hidden /> Comparación por sucursal</h2><p>Ventas, IVA, descuentos, anulaciones, gastos y resultado.</p></div></div>
      <div className="finance-table-wrap"><table className="finance-table">
        <thead><tr><th>Sucursal</th><th>Pagadas</th><th>Anuladas</th><th>Online</th><th>Brutas</th><th>Netas</th><th>IVA</th><th>Descuentos</th><th>Anulaciones</th><th>Gastos</th><th>Resultado</th></tr></thead>
        <tbody>{report.branchComparison.map((branch) => <tr key={branch.id}>
          <th scope="row">{branch.name} <small>{branch.code}</small></th>
          <td>{branch.paidCount}</td><td>{branch.voidCount}</td><td>{branch.onlineCount}</td>
          <td>{formatPrice(branch.gross)}</td><td>{formatPrice(branch.net)}</td>
          <td>{formatPrice(branch.paidTax + branch.onlineTax)}</td>
          <td>{formatPrice(branch.paidDiscount + branch.onlineDiscount)}</td>
          <td>{formatPrice(branch.voided)}</td><td>{formatPrice(branch.expenses)}</td>
          <td>{formatPrice(branch.operatingResult)}</td>
        </tr>)}</tbody>
      </table></div>
    </section>

    <section className="finance-section" aria-labelledby="finance-daily-title">
      <div className="account-section-heading"><div><h2 id="finance-daily-title">Ventas diarias</h2><p>Movimientos del periodo seleccionado.</p></div></div>
      {report.daily.length ? <div className="finance-table-wrap"><table className="finance-table">
        <thead><tr><th>Día</th><th>Sucursal</th><th>Pagadas</th><th>Online</th><th>Netas</th><th>IVA</th><th>Gastos</th><th>Resultado</th></tr></thead>
        <tbody>{report.daily.map((day) => <tr key={day.period + day.id}>
          <th scope="row">{day.period}</th><td>{day.name}</td><td>{day.paidCount}</td><td>{day.onlineCount}</td>
          <td>{formatPrice(day.net)}</td><td>{formatPrice(day.paidTax + day.onlineTax)}</td>
          <td>{formatPrice(day.expenses)}</td><td>{formatPrice(day.operatingResult)}</td>
        </tr>)}</tbody>
      </table></div> : <p className="finance-empty">No hay ventas en el periodo.</p>}
    </section>

    <section className="finance-section" aria-labelledby="finance-monthly-title">
      <div className="account-section-heading"><div><h2 id="finance-monthly-title">Resumen mensual</h2><p>Agrupación por mes y sucursal dentro del rango consultado.</p></div></div>
      {report.monthly.length ? <div className="finance-table-wrap"><table className="finance-table">
        <thead><tr><th>Mes</th><th>Sucursal</th><th>Netas</th><th>IVA</th><th>Gastos</th><th>Resultado</th></tr></thead>
        <tbody>{report.monthly.map((month) => <tr key={month.period + month.id}>
          <th scope="row">{month.period}</th><td>{month.name}</td><td>{formatPrice(month.net)}</td>
          <td>{formatPrice(month.paidTax + month.onlineTax)}</td><td>{formatPrice(month.expenses)}</td>
          <td>{formatPrice(month.operatingResult)}</td>
        </tr>)}</tbody>
      </table></div> : <p className="finance-empty">No hay datos mensuales.</p>}
    </section>

    <section className="finance-section" aria-labelledby="finance-expenses-title">
      <div className="account-section-heading"><div><h2 id="finance-expenses-title"><ReceiptText size={20} aria-hidden /> Gastos auditados</h2><p>Los gastos anulados conservan su registro.</p></div></div>
      <form className="finance-expense-form" onSubmit={createExpense}>
        <label>Sucursal<select value={expenseBranch} onChange={(event) => setExpenseBranch(event.target.value)} required>
          {report.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select></label>
        <label>Categoría<input value={category} onChange={(event) => setCategory(event.target.value)} minLength={2} maxLength={40} required /></label>
        <label>Descripción<input value={description} onChange={(event) => setDescription(event.target.value)} minLength={3} maxLength={200} required /></label>
        <label>Importe USD<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
        <label>Pago<select value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
          <option value="cash">Efectivo</option><option value="card">Tarjeta simulada</option><option value="transfer">Transferencia simulada</option>
        </select></label>
        <label>Fecha<input type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required /></label>
        <Button type="submit" disabled={busy || !report.branches.length}><Plus size={16} aria-hidden /> Registrar gasto</Button>
      </form>
      {report.expenses.length ? <div className="finance-table-wrap"><table className="finance-table">
        <thead><tr><th>Fecha</th><th>Sucursal</th><th>Categoría</th><th>Descripción</th><th>Importe</th><th>Pago</th><th>Estado</th><th /></tr></thead>
        <tbody>{report.expenses.map((expense) => <tr key={expense.id}>
          <th scope="row">{expense.date}</th><td>{expense.branchName}</td><td>{expense.category}</td><td>{expense.description}</td>
          <td>{formatPrice(expense.amount)}</td><td>{expense.method}</td>
          <td><span className={"finance-status status-" + expense.status}>{expense.status === "active" ? "Activo" : "Anulado"}</span></td>
          <td>{expense.status === "active" && <Button type="button" variant="outline" disabled={busy} onClick={() => void voidExpense(expense)}>Anular</Button>}</td>
        </tr>)}</tbody>
      </table></div> : <p className="finance-empty">No hay gastos registrados en el periodo.</p>}
    </section>

    <section className="finance-section" aria-labelledby="finance-shifts-title">
      <div className="account-section-heading"><div><h2 id="finance-shifts-title">Turnos de caja</h2><p>Apertura, cierre, efectivo esperado y diferencias.</p></div></div>
      {report.shifts.length ? <div className="finance-table-wrap"><table className="finance-table">
        <thead><tr><th>Sucursal</th><th>Cajero</th><th>Estado</th><th>Apertura</th><th>Fondo</th><th>Esperado</th><th>Contado</th><th>Diferencia</th></tr></thead>
        <tbody>{report.shifts.map((shift) => <tr key={shift.id}>
          <th scope="row">{shift.branchName}</th><td>{shift.staffName}</td>
          <td><span className={"finance-status status-" + shift.status}>{shift.status === "open" ? "Abierto" : "Cerrado"}</span></td>
          <td>{formatDate(shift.openedAt)}</td><td>{formatPrice(shift.openingCash)}</td>
          <td>{shift.expectedCash === null ? "—" : formatPrice(shift.expectedCash)}</td>
          <td>{shift.countedCash === null ? "—" : formatPrice(shift.countedCash)}</td>
          <td>{shift.difference === null ? "—" : formatPrice(shift.difference)}</td>
        </tr>)}</tbody>
      </table></div> : <p className="finance-empty">No hay turnos en el periodo.</p>}
    </section>

    <p className="finance-disclaimer">Reporte administrativo de demostración. No es una declaración oficial al SRI. Los importes están en USD y provienen de Turso Cloud.</p>
  </div>;
}
