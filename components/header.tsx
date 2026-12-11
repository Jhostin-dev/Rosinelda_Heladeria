"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "./brand-logo";
import { Menu, ShoppingBag, X } from "lucide-react";
import { Availability } from "./availability";
import { Button } from "./ui/button";
import { CART_UPDATED_EVENT, readCart } from "./shop/cart-client";
import type { Cart } from "@/lib/cart/model";

import { navigation } from "@/lib/navigation";

function countCartItems(cart: Cart) {
  return cart.items.reduce((sum, item) => sum + item.quantity, 0);
}

export function Header() {
  const [open, setOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus();
  }, [open]);

  useEffect(() => {
    const controller = new AbortController();
    readCart(controller.signal)
      .then((cart) => setCartCount(countCartItems(cart)))
      .catch(() => undefined);

    function handleCartUpdate(event: Event) {
      const customEvent = event as CustomEvent<Cart>;
      if (customEvent.detail) {
        setCartCount(countCartItems(customEvent.detail));
      }
    }

    window.addEventListener(CART_UPDATED_EVENT, handleCartUpdate);
    return () => {
      controller.abort();
      window.removeEventListener(CART_UPDATED_EVENT, handleCartUpdate);
    };
  }, []);

  const cartLabel = cartCount > 0
    ? `Carrito, ${cartCount} ${cartCount === 1 ? "producto" : "productos"}`
    : "Carrito";

  return <header className="site-header" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <div className="shell header-inner">
      <Link href="/#inicio" className="brand" aria-label="La Rosinelda, inicio">
        <BrandLogo />
      </Link>
      <nav ref={menu} id="site-navigation" aria-label="Navegación principal" className={open ? "site-nav is-open" : "site-nav"}>
        {navigation.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>)}
        <Availability className="mobile-login" label="Iniciar sesión" variant="outline" description="El acceso a cuentas estará disponible en una próxima etapa." />
      </nav>
      <div className="header-actions">
        <Availability className="desktop-login" label="Iniciar sesión" variant="outline" description="El acceso a cuentas estará disponible en una próxima etapa." />
        <Button asChild variant="icon" className="cart-trigger">
          <Link href="/carrito" aria-label={cartLabel}>
            <ShoppingBag size={21} aria-hidden />
            {cartCount > 0 && <span className="cart-badge" aria-hidden>{cartCount > 99 ? "99+" : cartCount}</span>}
          </Link>
        </Button>
        <Button ref={toggle} type="button" variant="icon" className="menu-toggle" aria-label={open ? "Cerrar menú" : "Abrir menú"} aria-expanded={open} aria-controls="site-navigation" onClick={() => setOpen(!open)}>
          {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </Button>
      </div>
    </div>
  </header>;
}
