"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/mi-cuenta", "Resumen"],
  ["/mis-pedidos", "Mis pedidos"],
  ["/mis-recompensas", "Mis recompensas"],
] as const;

export function AccountNav() {
  const pathname = usePathname();
  return <nav className="account-nav" aria-label="Secciones de mi cuenta">
    {links.map(([href, label]) => <Link key={href} href={href}
      aria-current={pathname === href ? "page" : undefined}
      className={pathname === href || (href === "/mis-pedidos" && pathname.startsWith("/mis-pedidos/")) ? "is-active" : undefined}>
      {label}
    </Link>)}
  </nav>;
}
