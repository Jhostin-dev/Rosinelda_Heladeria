"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, CircleAlert, Eye, EyeOff, KeyRound, LayoutDashboard, LockKeyhole, Mail,
  Sparkles, Store, UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { destinationForRole, type AccessRole } from "@/lib/auth/access";
import { notifyCustomerChange } from "@/components/customer/client";

type DemoState = { client: boolean; staff: boolean };
type SessionState = { customer: string | null; staff: "admin" | "cashier" | null };

const roleOptions = [
  {
    id: "client",
    label: "Cliente",
    description: "Club Rosinelda, sellos y recompensas",
    icon: UserRound,
  },
  {
    id: "cashier",
    label: "Cajero",
    description: "Punto de venta y gestión de pedidos",
    icon: Store,
  },
  {
    id: "admin",
    label: "Administrador",
    description: "Control del negocio, inventario y reportes",
    icon: LayoutDashboard,
  },
] as const satisfies readonly { id: AccessRole; label: string; description: string; icon: typeof UserRound }[];

const panelCopy = {
  client: {
    eyebrow: "Club Rosinelda",
    title: "Entra a tu cuenta",
    text: "Consulta tus compras, tus sellos y tus recompensas disponibles.",
  },
  cashier: {
    eyebrow: "Caja",
    title: "Acceso de cajero",
    text: "Entra al punto de venta y gestiona los pedidos de tus sucursales asignadas.",
  },
  admin: {
    eyebrow: "Administración",
    title: "Acceso de administrador",
    text: "Consulta ventas, inventario, finanzas y la operación autorizada de tu organización.",
  },
} as const;

export function UnifiedLogin({
  initialRole, next, demo, session,
}: {
  initialRole: AccessRole;
  next: string;
  demo: DemoState;
  session: SessionState;
}) {
  const router = useRouter();
  const [role, setRole] = useState<AccessRole>(initialRole);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<AccessRole | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function selectRole(nextRole: AccessRole) {
    setRole(nextRole);
    setError("");
    setNotice("");
    const url = new URL(window.location.href);
    url.searchParams.set("access", nextRole);
    window.history.replaceState({}, "", url);
  }

  function fail(message: string) {
    setError(message);
    setNotice("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (role === "client") {
        const response = await fetch("/api/cuenta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login", email, password }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "No pudimos iniciar sesión.");
        notifyCustomerChange(data.customer ?? null);
        router.push(next);
        router.refresh();
        return;
      }
      const response = await fetch("/api/caja", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", code, expectedRole: role }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos iniciar sesión.");
      const destination = destinationForRole(data.role === "admin" ? "admin" : "cashier");
      setNotice(data.role === "admin" && role === "cashier"
        ? "Tu cuenta tiene permisos de administración. Abrimos el panel administrativo."
        : "Acceso confirmado.");
      router.push(destination);
      router.refresh();
    } catch (failure) {
      fail(failure instanceof Error ? failure.message : "No pudimos iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin(target: AccessRole) {
    setError("");
    setNotice("");
    setDemoBusy(target);
    try {
      if (target === "client") {
        const response = await fetch("/api/cuenta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "demo-login" }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "La demo del Club no está disponible.");
        notifyCustomerChange(data.customer ?? null);
        router.push(next);
        router.refresh();
        return;
      }
      const response = await fetch("/api/caja", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "demo-login", role: target }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "La demo del personal no está disponible.");
      router.push(destinationForRole(data.role === "admin" ? "admin" : "cashier"));
      router.refresh();
    } catch (failure) {
      fail(failure instanceof Error ? failure.message : "La demo no está disponible.");
    } finally {
      setDemoBusy(null);
    }
  }

  const copy = panelCopy[role];
  const demoItems = [
    { role: "client" as const, label: "Demo cliente", available: demo.client },
    { role: "cashier" as const, label: "Demo cajero", available: demo.staff },
    { role: "admin" as const, label: "Demo administrador", available: demo.staff },
  ];

  return <section className="unified-login-card" aria-labelledby="unified-login-title">
    <fieldset className="access-choice">
      <legend>Elige tu espacio</legend>
      {roleOptions.map(({ id, label, description, icon: Icon }) => <label key={id}
        className={"access-card" + (role === id ? " is-active" : "")}>
        <input type="radio" name="access-role" value={id} checked={role === id}
          onChange={() => selectRole(id)} />
        <span className="access-icon" aria-hidden><Icon size={22} /></span>
        <span className="access-copy"><strong>{label}</strong><small>{description}</small></span>
      </label>)}
    </fieldset>

    {(session.customer || session.staff) && <div className="unified-session" role="status">
      <strong>Sesión abierta en este navegador</strong>
      <span>
        {session.customer && <Link href="/mi-cuenta">Mi cuenta</Link>}
        {session.customer && session.staff && " · "}
        {session.staff && <Link href={destinationForRole(session.staff)}>
          {session.staff === "admin" ? "Administración" : "Caja"}
        </Link>}
      </span>
    </div>}

    <div className="unified-login-panel" key={role}>
      <header>
        <p className="eyebrow">{copy.eyebrow}</p>
        <h2 id="unified-login-title">{copy.title}</h2>
        <p>{copy.text}</p>
      </header>

      <form className="customer-form" onSubmit={submit}>
        {role === "client" ? <>
          <label>
            <span>Correo electrónico</span>
            <span className="input-with-icon">
              <Mail size={18} aria-hidden />
              <input name="email" aria-label="Correo electrónico" type="email" autoComplete="email"
                value={email} onChange={(event) => setEmail(event.target.value)}
                maxLength={254} required placeholder="tu-correo@ejemplo.com" />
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
        </> : <>
          <label>
            <span>Código de acceso</span>
            <span className="input-with-icon">
              <KeyRound size={18} aria-hidden />
              <input name="code" aria-label="Código de acceso" type={visible ? "text" : "password"}
                autoComplete="off" spellCheck={false} value={code} maxLength={200}
                onChange={(event) => setCode(event.target.value)} required
                placeholder="Código privado de tu rol" />
              <button type="button" className="password-toggle" onClick={() => setVisible(!visible)}
                aria-label={visible ? "Ocultar código" : "Mostrar código"}>
                {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </span>
            <small>El personal usa el código privado asignado a su rol. No es la contraseña del Club.</small>
          </label>
        </>}

        {error && <p className="customer-form-error" role="alert">{error}</p>}
        {notice && <p className="unified-login-notice" role="status">{notice}</p>}

        <Button type="submit" disabled={busy || Boolean(demoBusy)}>
          {busy ? "Entrando…" : role === "client" ? "Entrar a mi cuenta"
            : role === "admin" ? "Entrar a administración" : "Entrar a caja"}
          {!busy && <ArrowRight size={17} aria-hidden />}
        </Button>

        {role === "client" && <p className="customer-switch">
          ¿Todavía no perteneces al club? <Link href={"/registro" + (next !== "/mi-cuenta" ? "?next=" + encodeURIComponent(next) : "")}>Regístrate gratis</Link>
        </p>}
      </form>
    </div>

    <section className="unified-demo" aria-labelledby="unified-demo-title">
      <header>
        <span className="unified-demo-icon" aria-hidden><Sparkles size={20} /></span>
        <div>
          <h2 id="unified-demo-title">Probar la demostración</h2>
          <p>Accesos ficticios con permisos reales solo en entornos de demostración aislados.</p>
        </div>
      </header>
      <div className="unified-demo-grid">
        {demoItems.map((item) => <button key={item.role} type="button" className="unified-demo-button"
          disabled={!item.available || busy || Boolean(demoBusy)} onClick={() => void demoLogin(item.role)}
          title={item.available ? "Iniciar sesión demo" : "Demo no disponible en este entorno"}>
          <span><strong>{item.label}</strong><small>{item.available
            ? demoBusy === item.role ? "Iniciando…" : "Entrar"
            : "No disponible"}</small></span>
          {item.available ? <ArrowRight size={16} aria-hidden /> : <CircleAlert size={16} aria-hidden />}
        </button>)}
      </div>
      {!demo.client && <p className="unified-demo-note">
        Las demos automáticas están deshabilitadas para proteger la base comercial. Usa tus credenciales privadas.
      </p>}
    </section>
  </section>;
}
