"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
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
  const links = admin ? [...sections, ["/admin", "Administración"], ["/admin/finanzas", "Finanzas"],
    ["/sucursales", "Sucursales"], ["/admin/inventario", "Inventario"], ["/admin/productos", "Productos"],
    ["/admin/empleados", "Personal"]] : sections;
  return <header className="site-header staff-header">
    <nav className="shell header-inner staff-nav" aria-label="Navegación del personal">
      <Link href="/caja" className="brand" aria-label="La Rosinelda, punto de venta"><BrandLogo /></Link>
      <div className="staff-links">{(admin && path === "/admin" ? [["/caja", "Punto de venta"]] : links).map(([href, label]) =>
      <Link key={href} href={href} aria-current={path === href || (
        href === "/caja/facturas" && path.startsWith(href + "/")
      ) || (href === "/admin" && path.startsWith("/admin/") && !links.some(([route]) => route === path)) ? "page" : undefined}>
        {label}
      </Link>)}</div>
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
