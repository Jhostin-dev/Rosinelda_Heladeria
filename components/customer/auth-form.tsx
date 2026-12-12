"use client";

import { validIdentity } from "@/lib/customers/identity-format";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, IdCard, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notifyCustomerChange } from "./client";

type AuthFormProps = {
  mode: "login" | "register";
  next: string;
};

export function AuthForm({ mode, next }: AuthFormProps) {
  const [identity, setIdentity] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const register = mode === "register";
  const switchHref = (register ? "/iniciar-sesion" : "/registro")
    + (next !== "/mi-cuenta" ? "?next=" + encodeURIComponent(next) : "");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (register && !validIdentity(identity, true)) { setError("Escribe una cédula válida de 10 dígitos."); return; }
    if (register && password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/cuenta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(register
          ? { action: "register", name, email, password, identity }
          : { action: "login", email, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No pudimos completar la solicitud.");
      notifyCustomerChange(data.customer ?? null);
      router.push(next);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos completar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="customer-form-card" aria-labelledby="customer-form-title">
    <header>
      <p className="eyebrow">{register ? "Club Rosinelda" : "Bienvenido de vuelta"}</p>
      <h2 id="customer-form-title">{register ? "Crea tu cuenta" : "Inicia sesión"}</h2>
      <p>{register
        ? "Guarda tus pedidos y suma un sello por cada compra válida."
        : "Consulta tus compras, tus sellos y tu tarjeta del club."}</p>
    </header>

    <form className="customer-form" onSubmit={submit}>
      {register && <label>
        <span>Nombre completo</span>
        <span className="input-with-icon">
          <UserRound size={18} aria-hidden />
          <input name="name" aria-label="Nombre completo" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)}
            minLength={2} maxLength={80} required placeholder="Ej. Ana Pérez (ficticio)" />
        </span>
      </label>}

      <label>
        <span>Correo electrónico</span>
        <span className="input-with-icon">
          <Mail size={18} aria-hidden />
          <input name="email" aria-label="Correo electrónico" type="email" autoComplete="email" value={email}
            onChange={(event) => setEmail(event.target.value)} maxLength={254} required placeholder="tu-correo@ejemplo.com" />
        </span>
      </label>

      {register && <label>
        <span>Cédula ecuatoriana</span>
        <span className="input-with-icon">
          <IdCard size={18} aria-hidden />
          <input name="identity" aria-label="Cédula ecuatoriana" autoComplete="off" inputMode="numeric"
            pattern="[0-9]{10}" maxLength={10} required placeholder="10 dígitos"
            value={identity} onChange={(event) => setIdentity(event.target.value)} />
        </span>
        <small>Se usa para localizar tu membresía al comprar presencialmente.</small>
      </label>}
      <label>
        <span>Contraseña</span>
        <span className="input-with-icon">
          <LockKeyhole size={18} aria-hidden />
          <input name="password" aria-label="Contraseña" type={visible ? "text" : "password"}
            autoComplete={register ? "new-password" : "current-password"} value={password}
            onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={128} required />
          <button type="button" className="password-toggle" onClick={() => setVisible(!visible)}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}>
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </span>
        {register && <small>Mínimo 8 caracteres, con al menos una letra y un número.</small>}
      </label>

      {register && <label>
        <span>Confirmar contraseña</span>
        <span className="input-with-icon">
          <LockKeyhole size={18} aria-hidden />
          <input name="confirmation" aria-label="Confirmar contraseña" type={visible ? "text" : "password"} autoComplete="new-password"
            value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
            minLength={8} maxLength={128} required />
        </span>
      </label>}

      {!register && <div className="customer-demo">
        <div>
          <strong>Cuenta de demostración</strong>
          <p>cliente@demo.rosinelda · Rosinelda2026!</p>
        </div>
        <Button type="button" variant="outline" onClick={() => {
          setEmail("cliente@demo.rosinelda");
          setPassword("Rosinelda2026!");
          setError("");
        }}>Usar demo</Button>
      </div>}

      {error && <p className="customer-form-error" role="alert">{error}</p>}

      <Button type="submit" disabled={busy}>
        {busy ? "Procesando…" : register ? "Crear mi cuenta" : "Entrar a mi cuenta"}
      </Button>

      {register && <p className="customer-form-legal">
        Esta cuenta es ficticia y se usa solo para la demostración de Rosinelda Smart. No ingreses cédulas ni datos reales.
      </p>}
    </form>

    <p className="customer-switch">
      {register ? "¿Ya tienes una cuenta?" : "¿Todavía no perteneces al club?"}{" "}
      <Link href={switchHref}>{register ? "Inicia sesión" : "Regístrate gratis"}</Link>
    </p>
  </section>;
}
