"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Clock3, Ticket, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/customers/model";
import { type RedemptionBranch, type RedemptionRequest, type RedemptionReward, redemptionStatusLabel } from "@/lib/loyalty/model";

type RedemptionPanelProps = {
  points: number;
  rewards: RedemptionReward[];
  branches: RedemptionBranch[];
  requests: RedemptionRequest[];
};

function statusIcon(status: RedemptionRequest["status"]) {
  if (status === "confirmed") return <CheckCircle2 size={17} aria-hidden />;
  if (status === "cancelled") return <XCircle size={17} aria-hidden />;
  return <Clock3 size={17} aria-hidden />;
}

export function RedemptionPanel({ points, rewards, branches, requests }: RedemptionPanelProps) {
  const router = useRouter();
  const available = rewards.filter((reward) => reward.available);
  const minimumPoints = rewards.length ? Math.min(...rewards.map((reward) => reward.pointsRequired)) : 10;
  const pending = requests.find((request) => request.status === "pending");
  const [rewardId, setRewardId] = useState(available[0]?.id ?? rewards[0]?.id ?? "");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const selectedRewardId = rewards.some((reward) => reward.id === rewardId) ? rewardId : available[0]?.id ?? rewards[0]?.id ?? "";
  const selectedBranchId = branches.some((branch) => branch.id === branchId) ? branchId : branches[0]?.id ?? "";

  async function requestReward(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/cuenta/recompensas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", rewardId: selectedRewardId, branchId: selectedBranchId, key: crypto.randomUUID() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos registrar la solicitud.");
      setMessage("Solicitud registrada. Muestra el código en caja para confirmar el canje.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos registrar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(request: RedemptionRequest) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/cuenta/recompensas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", requestId: request.id, key: crypto.randomUUID() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos cancelar la solicitud.");
      setMessage("Solicitud cancelada.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos cancelar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="redemption-panel" aria-labelledby="redemption-title">
    <div className="account-section-heading">
      <div>
        <h2 id="redemption-title"><Ticket size={22} aria-hidden /> Solicitar mi recompensa</h2>
        <p>Elige el premio y la sucursal. La solicitud queda pendiente hasta que caja la confirme.</p>
      </div>
    </div>

    {pending ? <div className="redemption-pending">
      <div>
        <p className="eyebrow"><Clock3 size={15} aria-hidden /> Solicitud pendiente</p>
        <h3>{pending.rewardName}</h3>
        <p>{pending.branchName} · solicitada el {formatDate(pending.createdAt)}</p>
        <p className="redemption-code">Código: <strong>{pending.code}</strong></p>
        <p className="redemption-hint">Preséntalo en caja. La recompensa se descuenta de tus sellos al confirmar el canje.</p>
      </div>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void cancelRequest(pending)}>
        Cancelar solicitud
      </Button>
    </div> : <>
      {available.length === 0 && <div className="redemption-empty">
        <CircleAlert size={20} aria-hidden />
        <p>Necesitas {minimumPoints} sellos para solicitar una recompensa. Tienes {points}.</p>
      </div>}

      <form className="redemption-form" onSubmit={requestReward}>
        <label>Recompensa
          <select value={selectedRewardId} onChange={(event) => setRewardId(event.target.value)} required>
            {rewards.map((reward) => <option key={reward.id} value={reward.id} disabled={!reward.available}>
              {reward.name} · {reward.pointsRequired} sellos{reward.available ? "" : " (faltan sellos)"}
            </option>)}
          </select>
        </label>
        <label>Sucursal de retiro
          <select value={selectedBranchId} onChange={(event) => setBranchId(event.target.value)} required>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={busy || !available.length || !branches.length}>
          {busy ? "Registrando…" : "Solicitar canje"}
        </Button>
      </form>
    </>}

    {message && <p className="redemption-message" role="status">{message}</p>}
    {error && <p className="redemption-error" role="alert">{error}</p>}

    {requests.length > 0 && <div className="redemption-history">
      <h3>Historial de solicitudes</h3>
      <ul>
        {requests.map((request) => <li key={request.id}>
          <span className={"status-badge status-" + request.status}>{statusIcon(request.status)} {redemptionStatusLabel(request.status)}</span>
          <div>
            <strong>{request.rewardName}</strong>
            <p>{request.code} · {request.branchName} · {formatDate(request.createdAt)}</p>
            {request.confirmedAt && <p>Confirmada el {formatDate(request.confirmedAt)}</p>}
            {request.cancellationReason && <p>{request.cancellationReason}</p>}
          </div>
        </li>)}
      </ul>
    </div>}
  </section>;
}
