"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, ChevronRight, CircleCheck, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messageOf, posRequest } from "@/components/pos/client";
import { legacyBranchId, type BranchAccess, type BranchDetail } from "@/lib/branches/model";

class BranchRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(query = "", data?: object): Promise<T> {
  const response = await fetch("/api/sucursales" + query, {
    cache: "no-store",
    ...(data && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) throw new BranchRequestError(result.error ?? "No se pudo consultar la sucursal.", response.status);
  return result as T;
}

export function BranchWorkspace() {
  const [access, setAccess] = useState<BranchAccess | null>(null);
  const [detail, setDetail] = useState<BranchDetail | null>(null);
  const [state, setState] = useState<"loading" | "login" | "ready" | "error">("loading");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function load() {
    setState("loading");
    setError("");
    try {
      const view = await request<BranchAccess>();
      const initial = view.branches[0];
      const selection = initial ? await request<BranchDetail>("?branchId=" + encodeURIComponent(initial.id)) : null;
      setAccess(view);
      setDetail(selection);
      setState("ready");
    } catch (failure) {
      if (failure instanceof BranchRequestError && failure.status === 401) setState("login");
      else {
        setError(messageOf(failure));
        setState("error");
      }
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function openBranch(id: string) {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      setDetail(await request<BranchDetail>("?branchId=" + encodeURIComponent(id)));
    } catch (failure) {
      setError(messageOf(failure));
    } finally { setBusy(false); }
  }

  async function assign(id: string, active: boolean) {
    if (!detail) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await request("", { branchId: detail.branch.id, staffId: id, active });
      setDetail(await request<BranchDetail>("?branchId=" + encodeURIComponent(detail.branch.id)));
      setFeedback(active ? "Asignación activada." : "Asignación retirada.");
    } catch (failure) {
      setError(messageOf(failure));
    } finally { setBusy(false); }
  }

  return <>
    <header className="branches-header">
      <div><h1>Sucursales</h1>{access && state === "ready" && <p>{access.organization}</p>}</div>
      {access && state === "ready" && <div className="branches-toolbar">
        {access.role === "admin" && <Button asChild variant="outline"><Link href="/admin/finanzas">Dashboard financiero</Link></Button>}
        {access.branches.some((branch) => branch.id === legacyBranchId && branch.active) &&
          <Button asChild variant="outline"><Link href="/caja">Ir a caja</Link></Button>}
        <Button type="button" variant="outline" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await posRequest("", { action: "logout" });
            setAccess(null);
            setDetail(null);
            setState("login");
          } catch (failure) { setError(messageOf(failure)); }
          finally { setBusy(false); }
        }}>Cerrar sesión</Button>
      </div>}
    </header>

    {state === "loading" && <p className="branches-message" role="status">Cargando sucursales…</p>}
    {state === "error" && <div className="branches-message">
      <p role="alert">{error}</p><Button type="button" onClick={() => void load()}>Reintentar</Button>
    </div>}
    {state === "login" && <section className="branches-auth branches-message" aria-labelledby="branches-login">
      <h2 id="branches-login">Acceso del personal</h2>
      <form onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setBusy(true);
        try {
          await posRequest("", { action: "login", code });
          setCode("");
          await load();
        } catch (failure) { setError(messageOf(failure)); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="branch-code">Código de personal</label>
        <input id="branch-code" value={code} onChange={(event) => setCode(event.target.value)} type="password" autoComplete="current-password" required />
        <Button type="submit" disabled={busy}>Iniciar sesión</Button>
      </form>
      {error && <p role="alert" className="branch-error">{error}</p>}
    </section>}

    {access && state === "ready" && <div className="branches-main">
      <aside className="branches-sidebar" aria-labelledby="branch-directory-title">
        <div className="branch-identity"><Users aria-hidden size={19} /><div>
          <strong>{access.staff}</strong><p>{access.role === "admin" ? "Administración" : "Caja"}</p>
        </div></div>
        <nav aria-labelledby="branch-directory-title">
          <h2 id="branch-directory-title">Tus locales</h2>
          {access.branches.length === 0 && <p>No tienes sucursales asignadas.</p>}
          {access.branches.map((branch) => <button type="button" className="branch-nav-button" key={branch.id}
            aria-pressed={detail?.branch.id === branch.id} disabled={busy} onClick={() => void openBranch(branch.id)}>
            <MapPin size={18} aria-hidden /><span><strong>{branch.name}</strong><small>{branch.code}</small></span>
            <ChevronRight size={17} aria-hidden />
          </button>)}
        </nav>
      </aside>
      <div className="branch-content">
        {detail ? <section aria-labelledby="branch-detail-title" aria-busy={busy}>
          <header className="branch-title">
            <Building2 size={26} aria-hidden />
            <div><h2 id="branch-detail-title">{detail.branch.name}</h2><p>{detail.branch.code} · {detail.branch.active ? "Activa" : "Inactiva"}</p></div>
          </header>
          {access.role === "admin" ? <div className="branch-staff">
            <h3>Cajeros asignados</h3>
            {!detail.cashiers.length && <p>No hay cajeros activos en la organización.</p>}
            <ul>{detail.cashiers.map((cashier) => <li key={cashier.id}>
              <div><strong>{cashier.name}</strong><p>{cashier.assigned ? "Con acceso" : "Sin acceso"}</p></div>
              <Button variant="outline" type="button" disabled={busy || !detail.branch.active}
                aria-label={(cashier.assigned ? "Retirar acceso a " : "Asignar acceso a ") + cashier.name}
                onClick={() => void assign(cashier.id, !cashier.assigned)}>
                {cashier.assigned ? "Retirar acceso" : "Asignar acceso"}
              </Button>
            </li>)}</ul>
          </div> : <p className="branch-access"><CircleCheck size={19} aria-hidden /> Tienes acceso a este local.</p>}
        </section> : <p>Pide a un administrador que asigne tu cuenta a un local.</p>}
        {feedback && <p className="branch-feedback" role="status">{feedback}</p>}
        {error && <p className="branch-error" role="alert">{error}</p>}
      </div>
    </div>}
  </>;
}
