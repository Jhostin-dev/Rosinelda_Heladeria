import { maxQuantity, maxToppings, type Selection } from "@/lib/builder/model";

export const cartCookie = "rosinelda_cart";

export type CartLine = {
  key: string;
  name: string;
  description: string;
  unitPriceInCents: number;
  quantity: number;
  demo: boolean;
};

export type Cart = {
  items: CartLine[];
  subtotal: number;
  tax: number;
  total: number;
  taxBps: number;
};

export type AddItem =
  | { action: "add-product"; productId: string; quantity: number }
  | ({ action: "add-custom"; quantity: number } & Selection);

export type CartMutation = AddItem
  | { action: "set-quantity"; key: string; quantity: number }
  | { action: "remove"; key: string };

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,64}$/.test(value);
}

export function validQuantity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= maxQuantity;
}

export function parseCartMutation(body: unknown): CartMutation | null {
  if (!body || typeof body !== "object" || !("action" in body)) return null;
  const input = body as Record<string, unknown>;

  if (input.action === "add-product" && validId(input.productId) && validQuantity(input.quantity)) {
    return { action: input.action, productId: input.productId, quantity: input.quantity };
  }

  if (input.action === "add-custom" && validId(input.presentation) && validId(input.flavor)
    && Array.isArray(input.toppings) && input.toppings.length <= maxToppings
    && input.toppings.every(validId) && new Set(input.toppings).size === input.toppings.length
    && validQuantity(input.quantity)) {
    return { action: input.action, presentation: input.presentation, flavor: input.flavor, toppings: input.toppings, quantity: input.quantity };
  }

  if (typeof input.key !== "string" || !/^[a-f0-9]{64}$/.test(input.key)) return null;
  if (input.action === "set-quantity" && validQuantity(input.quantity)) {
    return { action: input.action, key: input.key, quantity: input.quantity };
  }
  if (input.action === "remove") return { action: input.action, key: input.key };
  return null;
}

export function cartTotals(items: CartLine[], taxBps: number): Cart {
  const subtotal = items.reduce((sum, item) => sum + item.unitPriceInCents * item.quantity, 0);
  const tax = Math.round(subtotal * taxBps / 10_000);
  return { items, subtotal, tax, total: subtotal + tax, taxBps };
}
