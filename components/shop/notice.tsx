import { IceCreamBowl } from "lucide-react";

export function ShopNotice({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="catalog-status">
    <span className="catalog-icon"><IceCreamBowl size={30} strokeWidth={1.6} aria-hidden /></span>
    <div><h3>{title}</h3><p>{children}</p></div>
  </div>;
}
