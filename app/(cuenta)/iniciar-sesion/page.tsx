import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { UnifiedLogin } from "@/components/auth/unified-login";
import { demoAccess } from "@/lib/auth/demo";
import { destinationForRole } from "@/lib/auth/access";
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
  } as { customer: string | null; staff: "admin" | "cashier" | "kitchen" | null };

  if (staff) redirect(destinationForRole(staff.role));
  if (customer) redirect(customerNext);

  const demo = db ? await demoAccess(db) : { client: false, staff: false, kitchen: false };

  return <main id="contenido" tabIndex={-1} className="shell section customer-page unified-login-page">
    <div className="unified-login-layout">
      <header className="unified-login-intro">
        <Link href="/" className="unified-login-brand" aria-label="La Rosinelda, volver al inicio">
          <BrandLogo />
        </Link>
        <h1>Bienvenido a Rosinelda</h1>
        <p className="intro">Accede a tu cuenta o al panel de trabajo.</p>
        {isDemoEnvironment() && <p className="demo-label demo-environment">
          Entorno de demostración · Los datos y accesos pueden ser ficticios.
        </p>}
      </header>

      <UnifiedLogin next={customerNext} demo={demo} session={session} />
    </div>
  </main>;
}
