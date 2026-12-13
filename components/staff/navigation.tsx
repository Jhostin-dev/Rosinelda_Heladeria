"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { messageOf, posRequest } from "@/components/pos/client";

const staffRoots = ["/caja", "/admin", "/sucursales"];
const sections = [
  ["/caja", "Nueva venta"],
  ["/caja/pedidos", "Pedidos web"],
  ["/caja/cocina", "Cocina"],
  ["/caja/turno", "Turno"],
  ["/caja/ventas", "Ventas del día"],
  ["/caja/canjes", "Recompensas"],
  ["/caja/facturas", "Facturas"],
] as const;

export function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return staffRoots.some((root) => path === root || path.startsWith(root + "/")) ? null : children;
}

export function StaffNavigation({ admin }: { admin: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const management = [
    ["/admin", "Resumen"], ["/admin/finanzas", "Finanzas"], ["/sucursales", "Sucursales"],
    ["/admin/inventario", "Inventario"], ["/admin/productos", "Productos"], ["/admin/empleados", "Personal"],
  ] as const;
  const active = (href: string) => path === href || (href === "/caja/facturas" && path.startsWith(href + "/"));
  const link = ([href, label]: readonly [string, string]) =>
    <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}>{label}</Link>;
  const dashboard = admin && path === "/admin";
  return <header className="site-header staff-header">
    <nav className="shell header-inner staff-nav" aria-label="Navegación del personal">
      <Link href="/caja" className="brand" aria-label="La Rosinelda, punto de venta"><BrandLogo /></Link>
      {dashboard ? <div className="staff-links">{link(["/caja", "Punto de venta"])}</div> : <>
        <div className="staff-links">{sections.slice(0, 3).map(link)}</div>
        <details className="staff-menu" key={path + "-operation"}>
          <summary>Operación <ChevronDown size={15} aria-hidden /></summary>
          <div className="staff-menu-links">{sections.slice(3).map(link)}</div>
        </details>
        {admin && <details className="staff-menu" key={path + "-management"}>
          <summary>{management.find(([href]) => active(href))?.[1] ?? "Administración"} <ChevronDown size={15} aria-hidden /></summary>
          <div className="staff-menu-links">{management.map(link)}</div>
        </details>}
      </>}
      <Button className="staff-logout" type="button" variant="outline" disabled={pending} onClick={async () => {
        setPending(true);
        setError("");
        try {
          await posRequest("", { action: "logout" });
          if (path === "/caja") window.location.reload();
          else {
            router.replace("/caja");
            router.refresh();
          }
        } catch (failure) {
          setError(messageOf(failure));
          setPending(false);
        }
      }}><LogOut size={17} aria-hidden /> Cerrar sesión</Button>
      {error && <p className="staff-nav-error" role="alert">{error}</p>}
    </nav>
  </header>;
}
