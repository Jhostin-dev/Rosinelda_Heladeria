import type { Cart, CartMutation } from "@/lib/cart/model";

async function requestCart(options: RequestInit) {
  const response = await fetch("/api/carrito", { ...options, cache: "no-store" });
  const data: Cart | { error: string } = await response.json();
  if (!response.ok || "error" in data) {
    throw new Error("error" in data ? data.error : "No pudimos abrir el carrito.");
  }

  return data;
}

let pending: Promise<unknown> = Promise.resolve();

export function readCart(signal?: AbortSignal) {
  return pending.then(() => requestCart({ signal }));
}

export function mutateCart(mutation: CartMutation) {
  // Evita que dos altas simultáneas abran sesiones distintas antes de recibir la cookie.
  const request = pending.then(() => requestCart({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(mutation),
  }));

  pending = request.catch(() => undefined);
  return request;
}
