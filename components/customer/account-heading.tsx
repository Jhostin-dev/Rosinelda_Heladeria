import { BadgeCheck } from "lucide-react";
import { AccountNav } from "./account-nav";
import { LogoutButton } from "./logout-button";
import type { CustomerSession } from "@/lib/customers/model";

export function AccountHeading({ customer, title, description }: {
  customer: CustomerSession;
  title: string;
  description: string;
}) {
  const firstName = customer.name.trim().split(/\s+/)[0];
  return <header className="account-heading">
    <div className="account-heading-top">
      <div>
        <p className="eyebrow">Club Rosinelda</p>
        <h1>{title}</h1>
        <p className="account-greeting">Hola, {firstName}. {description}</p>
        <p className="account-member-code">
          <BadgeCheck size={17} aria-hidden /> Código de membresía <strong>{customer.accountCode}</strong>
        </p>
      </div>
      <LogoutButton />
    </div>
    <AccountNav />
  </header>;
}
