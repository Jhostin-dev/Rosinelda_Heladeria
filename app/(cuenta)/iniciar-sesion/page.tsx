import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Gift, IceCreamCone, ReceiptText, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/customer/auth-form";
import { safeNextPath } from "@/lib/customers/model";
import { currentCustomer } from "@/lib/customers/session";

export const metadata: Metadata = { title: "Iniciar sesión | La Rosinelda" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNextPath((await searchParams).next);
  if (await currentCustomer()) redirect(next);

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <div className="customer-auth-layout">
      <header className="customer-intro">
        <p className="eyebrow"><Gift size={16} aria-hidden /> Club Rosinelda</p>
        <h1>Tu tarjeta del club, siempre contigo.</h1>
        <p className="intro">
          Entra para revisar tus compras, tus sellos y las recompensas que ya tienes disponibles.
        </p>
        <ul className="customer-benefits">
          <li><ReceiptText size={19} aria-hidden /><span><strong>Historial claro.</strong> Consulta el detalle de cada compra asociada a tu código.</span></li>
          <li><IceCreamCone size={19} aria-hidden /><span><strong>Sellos reales.</strong> Cada compra válida suma un sello en tu tarjeta digital.</span></li>
          <li><ShieldCheck size={19} aria-hidden /><span><strong>Acceso protegido.</strong> Solo tú puedes consultar la información de tu cuenta.</span></li>
        </ul>
      </header>
      <AuthForm mode="login" next={next} />
    </div>
  </main>;
}
