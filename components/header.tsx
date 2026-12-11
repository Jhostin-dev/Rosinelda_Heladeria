"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Menu, ShoppingBag, X } from "lucide-react";
import { Availability } from "./availability";
import { Button } from "./ui/button";

import { navigation } from "@/lib/navigation";

export function Header() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus();
  }, [open]);

  return <header className="site-header" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <div className="shell header-inner">
      <a href="#inicio" className="brand" aria-label="La Rosinelda, inicio">
        <Image src="/images/rosinelda.webp" width={54} height={54} alt="" />
        <span>La Rosinelda</span>
      </a>
      <nav ref={menu} id="site-navigation" aria-label="Navegación principal" className={open ? "site-nav is-open" : "site-nav"}>
        {navigation.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        <Availability className="mobile-login" label="Iniciar sesión" variant="outline" description="El acceso a cuentas estará disponible en una próxima etapa." />
      </nav>
      <div className="header-actions">
        <Availability className="desktop-login" label="Iniciar sesión" variant="outline" description="El acceso a cuentas estará disponible en una próxima etapa." />
        <Availability label="Carrito" variant="icon" description="El carrito estará disponible cuando habilitemos los pedidos en línea.">
          <ShoppingBag size={21} aria-hidden />
        </Availability>
        <Button ref={toggle} type="button" variant="icon" className="menu-toggle" aria-label={open ? "Cerrar menú" : "Abrir menú"} aria-expanded={open} aria-controls="site-navigation" onClick={() => setOpen(!open)}>
          {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </Button>
      </div>
    </div>
  </header>;
}
