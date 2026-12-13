"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ChefHat, CircleAlert, Eye, EyeOff, LayoutDashboard, LockKeyhole, Mail,
  Sparkles, Store, UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { destinationForRole } from "@/lib/auth/access";
import { notifyCustomerChange } from "@/components/customer/client";

type DemoRole = "client" | "admin" | "cashier" | "kitchen";
type DemoState = { client: boolean; staff: boolean; kitchen: boolean };
type SessionState = { customer: string | null; staff: "admin" | "cashier" | "kitchen" | null };

const demoRoles = [
  { id: "client", label: "Probar como cliente", short: "Cliente", description: "Club Rosinelda, sellos y recompensas", icon: UserRound },
  { id: "cashier", label: "Probar como cajero", short: "Cajero", description: "Punto de venta, pedidos y turno", icon: Store },
  { id: "kitchen", label: "Probar como cocina", short: "Cocina", description: "Pedidos y preparación en cocina", icon: ChefHat },
  { id: "admin", label: "Probar como administrador", short: "Administrador", description: "Control del negocio, inventario y reportes", icon: LayoutDashboard },
] as const;

export function UnifiedLogin({ next, demo, session }: {
  next: string;
  demo: DemoState;
  session: SessionState;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState("");
  const [demoError, setDemoError] = useState("");

  function destination(role: unknown) {
    if (role === "admin" || role === "cashier" || role === "kitchen") return destinationForRole(role);
    return next;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setDemoError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos iniciar sesión.");
      if (data.role === "client") notifyCustomerChange(data.customer ?? null);
      router.push(destination(data.role));
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin(target: DemoRole) {
    setError("");
    setDemoError("");
    setDemoBusy(target);
    try {
      const endpoint = target === "client" ? "/api/cuenta" : "/api/caja";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target === "client" ? { action: "demo-login" } : { action: "demo-login", role: target }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "La demo no está disponible.");
      if (target === "client") notifyCustomerChange(data.customer ?? null);
      router.push(destination(data.role));
      router.refresh();
    } catch (failure) {
      setDemoError(failure instanceof Error ? failure.message : "La demo no está disponible.");
    } finally {
      setDemoBusy(null);
    }
  }

  const demoItems = demoRoles.map((role) => ({
    ...role,
    available: role.id === "client" ? demo.client : role.id === "kitchen" ? demo.kitchen : demo.staff,
  }));

  return <section className="unified-login-card" aria-labelledby="unified-login-title">
    {(session.customer || session.staff) && <div className="unified-session" role="status">
      <strong>Sesión abierta en este navegador</strong>
      <span>
        {session.customer && <Link href="/mi-cuenta">Mi cuenta</Link>}
        {session.customer && session.staff && " · "}
        {session.staff && <Link href={destinationForRole(session.staff)}>
          {session.staff === "admin" ? "Administración" : session.staff === "kitchen" ? "Cocina" : "Caja"}
        </Link>}
      </span>
    </div>}

    <div className="unified-login-panel">
      <header>
        <h2 id="unified-login-title">Inicia sesión</h2>
        <p>Usa el correo o usuario de tu cuenta para entrar.</p>
      </header>

      <form className="customer-form" onSubmit={submit} aria-busy={busy}>
        <label>
          <span>Correo electrónico o usuario</span>
          <span className="input-with-icon">
            <Mail size={18} aria-hidden />
            <input name="identifier" aria-label="Correo electrónico o usuario" type="text"
              autoComplete="username" value={identifier} maxLength={254}
              onChange={(event) => setIdentifier(event.target.value)} required
              placeholder="tu-correo@ejemplo.com o usuario" />
          </span>
        </label>
        <label>
          <span>Contraseña</span>
          <span className="input-with-icon">
            <LockKeyhole size={18} aria-hidden />
            <input name="password" aria-label="Contraseña" type={visible ? "text" : "password"}
              autoComplete="current-password" value={password} maxLength={128}
              onChange={(event) => setPassword(event.target.value)} required />
            <button type="button" className="password-toggle" onClick={() => setVisible(!visible)}
              aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}>
              {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </span>
        </label>

        {error && <p className="customer-form-error" role="alert">{error}</p>}

        <Button type="submit" disabled={busy || Boolean(demoBusy)}>
          {busy ? "Iniciando sesión…" : "Iniciar sesión"}
          {!busy && <ArrowRight size={17} aria-hidden />}
        </Button>

        <p className="customer-switch">
          ¿Eres cliente nuevo? <Link href={"/registro" + (next !== "/mi-cuenta" ? "?next=" + encodeURIComponent(next) : "")}>Crear cuenta</Link>
        </p>
      </form>
    </div>

    <section className="unified-demo" aria-labelledby="unified-demo-title">
      <header>
        <span className="unified-demo-icon" aria-hidden><Sparkles size={20} /></span>
        <div>
          <h2 id="unified-demo-title">Explora Rosinelda Smart</h2>
          <p>Tres paneles con datos ficticios, solo en un entorno de demostración aislado.</p>
        </div>
      </header>
      <div className="unified-demo-grid">
        {demoItems.map((item) => <div key={item.id} className={"unified-demo-card" + (item.available ? "" : " is-unavailable")}>
          <span className="access-icon" aria-hidden><item.icon size={21} /></span>
          <strong>{item.short}</strong>
          <small>{item.description}</small>
          <button type="button" disabled={!item.available || busy || Boolean(demoBusy)}
            onClick={() => void demoLogin(item.id)}
            >
            {demoBusy === item.id ? "Iniciando…" : item.label}
            {item.available ? <ArrowRight size={15} aria-hidden /> : <CircleAlert size={15} aria-hidden />}
          </button>
          {!item.available && <small className="unified-demo-unavailable">No disponible en este entorno</small>}
        </div>)}
      </div>
      {demoError && <p className="customer-form-error" role="alert">{demoError}</p>}
      {demoItems.some((item) => !item.available) && <p className="unified-demo-note">
        {demoItems.some((item) => item.available) ? "Algunas demos requieren configuración adicional en el entorno aislado." : "Las demos requieren una vista previa autorizada con una base de prueba. Para entrar aquí, usa las credenciales de tu cuenta."}
      </p>}
    </section>
  </section>;
}
