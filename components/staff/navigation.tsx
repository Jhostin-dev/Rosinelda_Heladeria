"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { messageOf, posRequest } from "@/components/pos/client";
import type { StaffRole } from "@/lib/pos/model";

const staffRoots = ["/caja", "/admin", "/sucursales"];
const adminSections = [
  ["/caja", "Nueva venta"],
  ["/caja/pedidos", "Pedidos"],
  ["/caja/cocina", "Cocina"],
  ["/caja/turno", "Turno"],
  ["/caja/ventas", "Ventas del día"],
  ["/caja/canjes", "Recompensas"],
  ["/caja/facturas", "Facturas"],
] as const;
const cashierSections = [
  ["/caja", "Nueva venta"],
  ["/caja/pedidos", "Pedidos"],
  ["/caja/turno", "Mi turno"],
] as const;
const management = [
  ["/admin/finanzas", "Finanzas"], ["/admin/recompensas", "Recompensas"], ["/sucursales", "Sucursales"],
  ["/admin/inventario", "Inventario"], ["/admin/productos", "Productos"], ["/admin/empleados", "Personal"],
] as const;

export function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return staffRoots.some((root) => path === root || path.startsWith(root + "/")) ? null : children;
}

export function StaffNavigation({ role }: { role: StaffRole }) {
  const path = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const admin = role === "admin";
  const kitchen = role === "kitchen";
  const sections = admin ? adminSections : cashierSections;
  const active = (href: string) => path === href || (href === "/caja/facturas" && path.startsWith(href + "/"));
  const adminActive = path === "/admin" || path.startsWith("/admin/");
  const link = ([href, label]: readonly [string, string]) =>
    <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>{label}</Link>;
  const dashboard = admin && path === "/admin";
  const home = kitchen ? "/caja/cocina" : "/caja";
  return <header className="site-header staff-header">
    <nav className="shell header-inner staff-nav" aria-label="Navegación del personal">
      <Link href={home} className="brand" aria-label={kitchen ? "La Rosinelda, cocina" : "La Rosinelda, punto de venta"}><BrandLogo /></Link>
      {kitchen ? <div className="staff-links">
        <Link href="/caja/cocina" aria-current={path === "/caja/cocina" ? "page" : undefined}>Cocina</Link>
      </div> : !dashboard && <>
        <div className="staff-links">
          {admin ? sections.slice(0, 3).map(link) : sections.map(link)}
          {admin && <Link href="/admin" aria-current={adminActive ? "page" : undefined}>Administración</Link>}
        </div>
        {!admin && <details className="staff-menu" key={path + "-sales"}>
          <summary>Ventas y facturas <ChevronDown size={15} aria-hidden /></summary>
          <div className="staff-menu-links">
            {link(["/caja/ventas", "Ventas del día"])}
            {link(["/caja/facturas", "Facturas"])}
          </div>
        </details>}
        {admin && <details className="staff-menu" name="staff-sections" key={path + "-operation"}>
          <summary>Operación <ChevronDown size={15} aria-hidden /></summary>
          <div className="staff-menu-links">{sections.slice(3).map(link)}</div>
        </details>}
        {admin && <details className="staff-menu" name="staff-sections" key={path + "-management"}>
          <summary>{management.find(([href]) => active(href))?.[1] ?? "Gestión"} <ChevronDown size={15} aria-hidden /></summary>
          <div className="staff-menu-links">{management.map(link)}</div>
        </details>}
      </>}
      <Button className="staff-logout" type="button" variant="outline" disabled={pending} onClick={async () => {
        setPending(true);
        setError("");
        try {
          await posRequest("", { action: "logout" });
          router.replace("/iniciar-sesion");
          router.refresh();
        } catch (failure) {
          setError(messageOf(failure));
          setPending(false);
        }
      }}><LogOut size={17} aria-hidden /> Cerrar sesión</Button>
      {error && <p className="staff-nav-error" role="alert">{error}</p>}
    </nav>
  </header>;
}
