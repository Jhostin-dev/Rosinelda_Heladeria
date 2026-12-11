"use client";

import { useState } from "react";
import { CheckCircle2, Search, Ticket, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CashierRedemption } from "@/lib/loyalty/model";
import { redemptionStatusLabel } from "@/lib/loyalty/model";
import { messageOf } from "./client";

export function PosRedemptions() {
  const [code, setCode] = useState("");
  const [request, setRequest] = useState<CashierRedemption | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function lookup() {
    setBusy(true);
    setError("");
    setSuccess("");
    setRequest(null);
    try {
      const response = await fetch("/api/caja/recompensas?codigo=" + encodeURIComponent(code.trim().toUpperCase()));
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se encontró la solicitud.");
      setRequest(data.request);
      setCode(data.request.code);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!request) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/caja/recompensas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", code: request.code, key: crypto.randomUUID() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo confirmar el canje.");
      setRequest(data.request);
      setSuccess("Canje confirmado. El inventario y los sellos se actualizaron.");
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return <section className="pos-card pos-redemptions" aria-labelledby="pos-redemptions-title">
    <div className="pos-heading-row">
      <h2 id="pos-redemptions-title"><Ticket size={22} aria-hidden /> Canje de recompensas</h2>
      <span className="pos-redemptions-note">Solo sucursales autorizadas</span>
    </div>
    <form className="pos-redemption-search" onSubmit={(event) => { event.preventDefault(); void lookup(); }}>
      <label>Código de solicitud
        <input value={code} onChange={(event) => { setCode(event.target.value.toUpperCase()); setRequest(null); setError(""); setSuccess(""); }}
          maxLength={12} placeholder="REC-XXXXXXXX" required />
      </label>
      <Button type="submit" variant="outline" disabled={busy || code.trim().length < 8}>
        <Search size={16} aria-hidden /> {busy ? "Buscando…" : "Buscar"}
      </Button>
    </form>

    {request && <div className={"pos-redemption-detail status-" + request.status}>
      <div>
        <p className="pos-redemption-code">{request.code}</p>
        <h3>{request.rewardName}</h3>
        <p>{request.customerName} · {request.accountCode}</p>
        <p>{request.branchName} · {request.rewardCost} sellos · {request.points} disponibles</p>
        <p className="pos-redemption-product">{request.productName}</p>
      </div>
      <span className={"status-badge status-" + request.status}>{redemptionStatusLabel(request.status)}</span>
      {request.status === "pending" && request.canConfirm && <Button type="button" onClick={() => void confirm()}
        disabled={busy || request.points < request.rewardCost}>
        {busy ? "Confirmando…" : request.points < request.rewardCost ? "Sin sellos suficientes" : "Confirmar canje"}
      </Button>}
      {request.status === "confirmed" && <p className="pos-redemption-ok"><CheckCircle2 size={17} aria-hidden /> Recompensa entregada y registrada.</p>}
      {request.status === "cancelled" && <p className="pos-redemption-cancelled"><XCircle size={17} aria-hidden /> La solicitud fue cancelada por el cliente.</p>}
    </div>}

    {success && <p className="pos-approved" role="status">{success}</p>}
    {error && <p className="pos-error" role="alert">{error}</p>}
    <p className="pos-redemptions-help">La confirmación descuenta la receta completa del inventario de la sucursal y consume los sellos una sola vez.</p>
  </section>;
}
