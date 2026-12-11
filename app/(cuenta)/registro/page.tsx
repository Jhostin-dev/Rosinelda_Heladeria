import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Gift, IceCreamCone, Sparkles, UserRound } from "lucide-react";
import { AuthForm } from "@/components/customer/auth-form";
import { safeNextPath } from "@/lib/customers/model";
import { currentCustomer } from "@/lib/customers/session";

export const metadata: Metadata = { title: "Únete al Club Rosinelda | La Rosinelda" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNextPath((await searchParams).next);
  if (await currentCustomer()) redirect(next);

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <div className="customer-auth-layout">
      <header className="customer-intro">
        <p className="eyebrow"><Sparkles size={16} aria-hidden /> Club Rosinelda</p>
        <h1>Diez compras. Un helado gratis.</h1>
        <p className="intro">
          Crea tu cuenta ficticia para la demostración, recibe tu código de membresía y empieza a sumar sellos con cada compra válida.
        </p>
        <ul className="customer-benefits">
          <li><Gift size={19} aria-hidden /><span><strong>Una recompensa real.</strong> Al completar diez sellos, tu helado de recompensa queda disponible.</span></li>
          <li><IceCreamCone size={19} aria-hidden /><span><strong>Tu tarjeta digital.</strong> Consulta tus sellos y el avance de tu próxima recompensa.</span></li>
          <li><UserRound size={19} aria-hidden /><span><strong>Tu código de membresía.</strong> El cajero lo usa para asociar tus compras sin exponer datos personales.</span></li>
        </ul>
        <p className="customer-intro-note">
          Para la competencia usamos datos ficticios. No ingreses cédulas, tarjetas ni información personal real.
        </p>
      </header>
      <AuthForm mode="register" next={next} />
    </div>
  </main>;
}
