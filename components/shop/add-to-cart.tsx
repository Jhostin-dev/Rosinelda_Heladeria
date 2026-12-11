"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ShoppingBag } from "lucide-react";
import type { AddItem } from "@/lib/cart/model";
import { Button } from "@/components/ui/button";
import { mutateCart } from "./cart-client";

export function AddToCart({ item }: { item: AddItem | null }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [added, setAdded] = useState(false);

  async function add() {
    if (!item || pending) return;

    setPending(true);
    setAdded(false);
    setMessage("");
    try {
      await mutateCart(item);
      setAdded(true);
      setMessage("Agregado al carrito.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos agregarlo al carrito.");
    } finally {
      setPending(false);
    }
  }

  return <div className="add-control">
    <Button type="button" disabled={!item || pending} onClick={add}>
      {added ? <Check size={17} aria-hidden /> : <ShoppingBag size={17} aria-hidden />}
      {pending ? "Agregando…" : added ? "Agregado" : "Agregar al carrito"}
    </Button>
    <p role="status" aria-live="polite">{message} {added && <Link className="text-link" href="/carrito">Ver carrito</Link>}</p>
  </div>;
}
