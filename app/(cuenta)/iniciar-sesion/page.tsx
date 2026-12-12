import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { UnifiedLogin } from "@/components/auth/unified-login";
import { demoAccess } from "@/lib/auth/demo";
import { getDatabase } from "@/lib/db/client";
import { safeNextPath } from "@/lib/customers/model";
import { currentCustomer } from "@/lib/customers/session";
import { currentStaff } from "@/lib/pos/session";
import { isDemoEnvironment } from "@/lib/demo-environment";

export const metadata: Metadata = { title: "Acceso | La Rosinelda" };

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const requestedNext = safeNextPath((await searchParams).next);
  const customerNext = requestedNext.startsWith("/admin") || requestedNext.startsWith("/caja")
    ? "/mi-cuenta"
    : requestedNext;
  const [customer, staff] = await Promise.all([currentCustomer(), currentStaff()]);
  const db = getDatabase();
  const session = {
    customer: customer?.name ?? null,
    staff: staff?.role ?? null,
  } as { customer: string | null; staff: "admin" | "cashier" | null };

  if (staff) redirect(staff.role === "admin" ? "/admin" : "/caja");
  if (customer) redirect(customerNext);

  const demo = db ? await demoAccess(db) : { client: false, staff: false };

  return <main id="contenido" tabIndex={-1} className="shell section customer-page unified-login-page">
    <div className="unified-login-layout">
      <header className="unified-login-intro">
        <Link href="/" className="unified-login-brand" aria-label="La Rosinelda, volver al inicio">
          <BrandLogo />
        </Link>
        <p className="eyebrow">Rosinelda Smart</p>
        <h1>Bienvenido a Rosinelda</h1>
        <p className="intro">Accede a tu cuenta o al panel de trabajo.</p>
        {isDemoEnvironment() && <p className="demo-label demo-environment">
          Entorno de demostración · Los datos y accesos pueden ser ficticios.
        </p>}
        <ul className="unified-login-points">
          <li><UserRoundIcon /><span><strong>Un solo acceso.</strong> Tu cuenta determina si entras al Club, a caja o a administración.</span></li>
          <li><StoreIcon /><span><strong>Permisos reales.</strong> El navegador no elige el rol: el servidor valida tu cuenta y tu sucursal.</span></li>
          <li><ShieldIcon /><span><strong>Sesión protegida.</strong> Cookies HttpOnly, cierre revocable y límites de intentos.</span></li>
        </ul>
      </header>

      <UnifiedLogin next={customerNext} demo={demo} session={session} />
    </div>
  </main>;
}

function UserRoundIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
  </svg>;
}

function StoreIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 9l1.5-5h15L21 9" /><path d="M4 9v11h16V9" /><path d="M9 20v-6h6v6" />
  </svg>;
}

function ShieldIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><path d="m9 12 2 2 4-5" />
  </svg>;
}
