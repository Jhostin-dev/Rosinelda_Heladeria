import type { Metadata } from "next";
import Link from "next/link";
import { Gift, History, IceCreamCone, Sparkles } from "lucide-react";
import { AccountHeading } from "@/components/customer/account-heading";
import { CopyCodeButton } from "@/components/customer/copy-code";
import { LoyaltyCard } from "@/components/customer/loyalty-card";
import { RedemptionPanel } from "@/components/customer/redemption-panel";
import { Button } from "@/components/ui/button";
import { listActiveBranches } from "@/lib/branches/repository";
import { getCustomerDashboard } from "@/lib/customers/repository";
import { formatDate, stampsPerReward, type LoyaltyEntry } from "@/lib/customers/model";
import { requireCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import { readCustomerRedemptions, readCustomerRewards } from "@/lib/loyalty/service";

export const metadata: Metadata = { title: "Mis recompensas | La Rosinelda" };

function entryLabel(entry: LoyaltyEntry) {
  if (entry.kind === "earn") return entry.invoice ? "Compra válida" : "Compra en línea";
  if (entry.kind === "redeem") return "Recompensa canjeada";
  return "Ajuste por anulación";
}

function entryPoints(entry: LoyaltyEntry) {
  return entry.points > 0 ? "+" + entry.points : String(entry.points);
}

export default async function RewardsPage() {
  const customer = await requireCustomer();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar las recompensas.");
  const [dashboard, rewards, branches, requests] = await Promise.all([
    getCustomerDashboard(db, customer),
    readCustomerRewards(db, customer.id),
    listActiveBranches(db),
    readCustomerRedemptions(db, customer.id),
  ]);
  const nextReward = rewards.find((reward) => !reward.available);

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <AccountHeading customer={customer} title="Mis recompensas"
      description="Cada compra válida suma un sello. Al completar diez, tu helado de recompensa queda disponible." />

    <div className="reward-hero">
      <LoyaltyCard points={dashboard.points} accountCode={customer.accountCode} />
      <div className="reward-hero-copy">
        <p className="eyebrow"><Sparkles size={16} aria-hidden /> Tu avance</p>
        <h2>{dashboard.freeRewards > 0
          ? dashboard.freeRewards === 1 ? "¡Tienes una recompensa lista!" : "¡Tienes recompensas listas!"
          : nextReward
            ? `Te faltan ${nextReward.pointsRequired - dashboard.points} sellos`
            : "Sigue sumando sellos"}</h2>
        <p>Solicita tu recompensa aquí, elige la sucursal y presenta el código en caja para confirmar el canje.</p>
        <div className="reward-hero-actions">
          <CopyCodeButton code={customer.accountCode} />
          <Button asChild variant="outline"><Link href="/catalogo"><IceCreamCone size={17} aria-hidden /> Ver catálogo</Link></Button>
        </div>
      </div>
    </div>

    <section className="customer-section" aria-labelledby="rewards-title">
      <div className="account-section-heading">
        <div><h2 id="rewards-title">Recompensas del club</h2><p>Solicita una recompensa y confírmala en caja con tu código.</p></div>
      </div>
      {rewards.length ? <ul className="rewards-grid">
        {rewards.map((reward) => <li className={"reward-card" + (reward.available ? " is-available" : "")} key={reward.id}>
          <div className="reward-icon"><Gift size={24} aria-hidden /></div>
          <div>
            <h3>{reward.name}</h3>
            <p>{reward.productName}</p>
            <p className="reward-cost">{reward.pointsRequired} sellos</p>
          </div>
          <span className="reward-state">{reward.available
            ? "Disponible"
            : `Faltan ${reward.pointsRequired - dashboard.points} sellos`}</span>
        </li>)}
      </ul> : <div className="catalog-status">
        <span className="catalog-icon"><Gift size={30} strokeWidth={1.6} aria-hidden /></span>
        <div><h3>Recompensas en preparación</h3><p>El catálogo de recompensas todavía no tiene opciones activas.</p></div>
      </div>}
    </section>

    <RedemptionPanel points={dashboard.points} rewards={rewards} branches={branches} requests={requests} />

    <section className="customer-section" aria-labelledby="loyalty-history-title">
      <div className="account-section-heading">
        <div><h2 id="loyalty-history-title">Movimientos de sellos</h2><p>Las compras anuladas revierten el sello en el mismo historial.</p></div>
      </div>
      {dashboard.entries.length ? <ol className="loyalty-timeline">
        {dashboard.entries.map((entry) => <li key={entry.id} className={"loyalty-entry kind-" + entry.kind}>
          <span className="loyalty-entry-dot" aria-hidden><History size={17} /></span>
          <div>
            <strong>{entryLabel(entry)}</strong>
            <p>{formatDate(entry.createdAt)}{entry.invoice ? " · " + entry.invoice : ""}</p>
          </div>
          <span className={"loyalty-entry-points" + (entry.points < 0 ? " is-negative" : "")}>{entryPoints(entry)}</span>
        </li>)}
      </ol> : <div className="catalog-status">
        <span className="catalog-icon"><History size={30} strokeWidth={1.6} aria-hidden /></span>
        <div><h3>Tu historial de sellos está vacío</h3><p>Cuando se registre tu primera compra válida, verás el movimiento aquí.</p></div>
      </div>}
    </section>

    <section className="customer-how" aria-labelledby="how-title">
      <h2 id="how-title">Cómo funciona el Club Rosinelda</h2>
      <ol>
        <li><span>1</span><p><strong>Compra y asocia tu código.</strong> El cajero registra la venta con tu código de membresía.</p></li>
        <li><span>2</span><p><strong>Suma un sello.</strong> Solo las compras completadas y pagadas generan un sello.</p></li>
        <li><span>3</span><p><strong>Completa {stampsPerReward} sellos.</strong> Tu helado de recompensa queda disponible para canjear en caja.</p></li>
      </ol>
    </section>
  </main>;
}
