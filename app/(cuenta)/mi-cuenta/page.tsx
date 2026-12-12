import { IdentityForm } from "@/components/customer/identity-form";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Gift, IceCreamCone, Mail, ReceiptText, Sparkles } from "lucide-react";
import { AccountHeading } from "@/components/customer/account-heading";
import { LoyaltyCard } from "@/components/customer/loyalty-card";
import { OrderList } from "@/components/customer/order-list";
import { Button } from "@/components/ui/button";
import { getCustomerDashboard } from "@/lib/customers/repository";
import { formatDate } from "@/lib/customers/model";
import { requireCustomer } from "@/lib/customers/session";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Mi cuenta | La Rosinelda" };

export default async function AccountPage() {
  const customer = await requireCustomer();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para consultar la cuenta.");
  const identity = await db.execute({sql: "SELECT 1 FROM customer_accounts WHERE customer_id=? AND identity_digest IS NOT NULL", args:[customer.id]});
  const dashboard = await getCustomerDashboard(db, customer);

  return <main id="contenido" tabIndex={-1} className="shell section customer-page">
    <AccountHeading customer={customer} title="Mi cuenta"
      description="Aquí tienes el resumen de tu tarjeta, tus compras y tu avance en el club." />

    {dashboard.freeRewards > 0 && <div className="customer-celebration" role="status">
      <Gift size={22} aria-hidden />
      <p>Tienes {dashboard.freeRewards === 1 ? "una recompensa disponible" : dashboard.freeRewards + " recompensas disponibles"}. Preséntate en caja con tu código de membresía.
        <Link className="text-link" href="/mis-recompensas"> Ver mis recompensas</Link>
      </p>
    </div>}

    <div className="account-grid">
      <section className="account-panel" aria-labelledby="profile-title">
        <h2 id="profile-title">Datos de tu cuenta</h2>
        <dl className="account-details">
          <div><dt>Nombre</dt><dd>{customer.name}</dd></div>
          <div><dt>Correo</dt><dd><Mail size={16} aria-hidden /> {customer.email}</dd></div>
          <div><dt>Miembro desde</dt><dd>{formatDate(customer.createdAt)}</dd></div>
          <div><dt>Sellos actuales</dt><dd>{dashboard.stamps} de 10</dd></div>
          <div><dt>Compra acumulada</dt><dd>{formatPrice(dashboard.orders.filter((order) => order.status === "paid").reduce((sum, order) => sum + order.total, 0))}</dd></div>
        </dl>
        {!identity.rows.length && <IdentityForm />}
        <div className="account-panel-actions">
          <Button asChild variant="outline"><Link href="/catalogo"><IceCreamCone size={17} aria-hidden /> Ver catálogo</Link></Button>
          <Button asChild><Link href="/constructor"><Sparkles size={17} aria-hidden /> Crear mi helado</Link></Button>
        </div>
      </section>

      <section aria-labelledby="loyalty-title">
        <div className="account-section-heading">
          <div><h2 id="loyalty-title">Tu tarjeta del club</h2><p>Cada compra válida suma un sello.</p></div>
          <Link className="text-link" href="/mis-recompensas">Ver detalle <ArrowRight size={15} aria-hidden /></Link>
        </div>
        <LoyaltyCard points={dashboard.points} accountCode={customer.accountCode} />
      </section>
    </div>

    <section className="customer-section" aria-labelledby="recent-orders-title">
      <div className="account-section-heading">
        <div><h2 id="recent-orders-title">Compras recientes</h2><p>Tus últimas ventas asociadas al código {customer.accountCode}.</p></div>
        <Link className="text-link" href="/mis-pedidos">Ver todas <ArrowRight size={15} aria-hidden /></Link>
      </div>
      {dashboard.orders.length ? <OrderList orders={dashboard.orders.slice(0, 3)} /> : <div className="catalog-status">
        <span className="catalog-icon"><ReceiptText size={30} strokeWidth={1.6} aria-hidden /></span>
        <div><h3>Aún no hay compras asociadas</h3><p>Cuando el cajero registre una venta con tu código de membresía, aparecerá aquí.</p></div>
      </div>}
    </section>
  </main>;
}
