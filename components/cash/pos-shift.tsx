"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3, LockKeyhole, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { formatPrice } from "@/lib/money";
import { toCents } from "@/lib/pos/model";

type ShiftView = {
  id: string;
  branchId: string;
  branchName: string;
  staffId: string;
  staffName: string;
  status: "open" | "closed";
  openingCash: number;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
  closedByName: string | null;
};

type ShiftData = {
  branches: { id: string; code: string; name: string }[];
  shifts: ShiftView[];
  open: ShiftView | null;
};

export function PosShift() {
  const [data, setData] = useState<ShiftData | null>(null);
  const [branchId, setBranchId] = useState("");
  const [openingCash, setOpeningCash] = useState("0");
  const [countedCash, setCountedCash] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function load(branch?: string) {
    setBusy(true);
    setError("");
    try {
      const query = branch ? "?branchId=" + encodeURIComponent(branch) : "";
      const response = await fetch("/api/caja/turno" + query, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setData(null);
        setError("Abre una sesión de caja para gestionar turnos.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "No pudimos cargar los turnos.");
      setData(result);
      setBranchId(result.open?.branchId ?? branch ?? result.branches[0]?.id ?? "");
      setCountedCash(result.open?.expectedCash ? String(result.open.expectedCash / 100) : "");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos cargar los turnos.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function open(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = toCents(openingCash);
    if (cents === null) { setError("Escribe un fondo inicial válido."); return; }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/caja/turno", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", branchId, openingCash: cents, key: crypto.randomUUID(), note: notes }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? "No se pudo abrir el turno.");
      setFeedback("Turno abierto.");
      setNotes("");
      await load(branchId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo abrir el turno.");
    } finally {
      setBusy(false);
    }
  }

  async function close(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data?.open) return;
    const cents = toCents(countedCash);
    if (cents === null) { setError("Escribe el efectivo contado."); return; }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/caja/turno", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", shiftId: data.open.id, countedCash: cents, key: crypto.randomUUID(), notes }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? "No se pudo cerrar el turno.");
      setFeedback("Turno cerrado. El efectivo esperado y la diferencia quedaron registrados.");
      setNotes("");
      await load(branchId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo cerrar el turno.");
    } finally {
      setBusy(false);
    }
  }

  if (!data && !error) return <p className="catalog-status" role="status">Cargando turno de caja…</p>;

  return <>
    <div className="pos-orders-toolbar">
      <Button asChild variant="outline"><Link href="/caja">Volver a caja</Link></Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void load(branchId)}><RefreshCw size={16} aria-hidden /> Actualizar</Button>
    </div>
    {feedback && <p className="pos-approved" role="status">{feedback}</p>}
    {error && <p className="pos-error" role="alert">{error}</p>}
    {data && <>
      <div className="shift-branch">
        <label>Sucursal<select value={branchId} onChange={(event) => { setBranchId(event.target.value); void load(event.target.value); }} disabled={busy}>
          {data.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code}</option>)}
        </select></label>
      </div>

      {data.open ? <section className="shift-card shift-open" aria-labelledby="shift-open-title">
        <div>
          <p className="eyebrow"><Clock3 size={15} aria-hidden /> Turno abierto</p>
          <h2 id="shift-open-title">{data.open.branchName}</h2>
          <p>{data.open.staffName} · {formatDate(data.open.openedAt)}</p>
          <p>Fondo inicial: <strong>{formatPrice(data.open.openingCash)}</strong></p>
          {data.open.notes && <p>Observaciones: {data.open.notes}</p>}
        </div>
        <form className="shift-form" onSubmit={close}>
          <label>Efectivo contado<input inputMode="decimal" value={countedCash} onChange={(event) => setCountedCash(event.target.value)} required /></label>
          <label>Observaciones<input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={200} /></label>
          <Button type="submit" disabled={busy}>{busy ? "Cerrando…" : "Cerrar turno"}</Button>
        </form>
      </section> : <section className="shift-card" aria-labelledby="shift-open-form-title">
        <div>
          <p className="eyebrow"><LockKeyhole size={15} aria-hidden /> Sin turno abierto</p>
          <h2 id="shift-open-form-title">Abre tu turno</h2>
          <p>Registra el fondo inicial antes de cobrar en efectivo.</p>
        </div>
        <form className="shift-form" onSubmit={open}>
          <label>Fondo inicial en USD<input inputMode="decimal" value={openingCash} onChange={(event) => setOpeningCash(event.target.value)} required /></label>
          <label>Observaciones<input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={200} /></label>
          <Button type="submit" disabled={busy || !branchId}>{busy ? "Abriendo…" : "Abrir turno"}</Button>
        </form>
      </section>}

      <section className="financial-table-section" aria-labelledby="shift-history-title">
        <div className="account-section-heading"><div><h2 id="shift-history-title">Últimos turnos</h2><p>Apertura, cierre, efectivo esperado, contado y diferencia.</p></div></div>
        {data.shifts.length ? <div className="finance-table-wrap"><table className="finance-table">
          <thead><tr><th>Sucursal</th><th>Cajero</th><th>Estado</th><th>Apertura</th><th>Fondo</th><th>Esperado</th><th>Contado</th><th>Diferencia</th></tr></thead>
          <tbody>{data.shifts.map((shift) => <tr key={shift.id}>
            <th scope="row">{shift.branchName}</th><td>{shift.staffName}</td>
            <td><span className={"finance-status status-" + shift.status}>{shift.status === "open" ? "Abierto" : "Cerrado"}</span></td>
            <td>{formatDate(shift.openedAt)}</td><td>{formatPrice(shift.openingCash)}</td>
            <td>{shift.expectedCash === null ? "—" : formatPrice(shift.expectedCash)}</td>
            <td>{shift.countedCash === null ? "—" : formatPrice(shift.countedCash)}</td>
            <td>{shift.difference === null ? "—" : formatPrice(shift.difference)}</td>
          </tr>)}</tbody>
        </table></div> : <p className="finance-empty">Todavía no hay turnos registrados.</p>}
      </section>
    </>}
  </>;
}
