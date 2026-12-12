import "server-only";
import { createHash } from "node:crypto";
import type { Client } from "@libsql/client/web";
import { optionTotal, selectedOptions } from "@/lib/builder/model";
import { getBuilderOptions } from "@/lib/builder/repository";
import { getProduct } from "@/lib/catalog";
import { cartTotals, parseCartMutation, type AddItem, type CartLine, type CartMutation } from "./model";

const maxLines = 100;

export class CartConflict extends Error {}

function fallbackTaxBps() {
  const value = process.env.CART_TAX_BPS?.trim() || "0";
  if (!/^\d{1,5}$/.test(value) || Number(value) > 10_000) {
    throw new Error("CART_TAX_BPS debe ser un entero entre 0 y 10000.");
  }
  return Number(value);
}

async function currentTaxBps(database: Client | null) {
  if (!database) return fallbackTaxBps();
  const now = new Date().toISOString();
  const result = await database.execute({
    sql: `SELECT rate_bps FROM tax_rates
      WHERE effective_from <= ? AND (effective_until IS NULL OR effective_until > ?)
      ORDER BY effective_from DESC LIMIT 1`,
    args: [now, now],
  });
  return result.rows.length ? Number(result.rows[0].rate_bps) : fallbackTaxBps();
}

export async function getCart(database: Client | null, cartId?: string) {
  const rate = await currentTaxBps(database);
  if (!database || !cartId) return cartTotals([], rate);

  const { rows } = await database.execute({
    sql: "SELECT line_key, name, description, unit_price_cents, quantity, is_demo FROM cart_items WHERE cart_id = ? ORDER BY rowid",
    args: [cartId],
  });

  return cartTotals(rows.map((row): CartLine => ({
    key: String(row.line_key),
    name: String(row.name),
    description: String(row.description),
    unitPriceInCents: Number(row.unit_price_cents),
    quantity: Number(row.quantity),
    demo: row.is_demo === 1,
  })), rate);
}

async function resolveLine(mutation: AddItem) {
  if (mutation.action === "add-product") {
    const product = await getProduct(mutation.productId);
    if (!product) throw new CartConflict("Este producto ya no está disponible.");
    if (!product.purchasable) {
      throw new CartConflict("Este producto aún no tiene precio confirmado y no puede comprarse en línea.");
    }
    return {
      productId: product.id, configuration: null, name: product.name, description: product.category,
      price: product.priceInCents, demo: product.demo, fingerprint: [product.id],
    };
  }

  const options = await getBuilderOptions();
  const selected = selectedOptions(options, mutation);
  if (!selected) throw new CartConflict("Alguna opción dejó de estar disponible. Actualiza el constructor.");

  return {
    productId: null,
    configuration: JSON.stringify(selected.map((option) => ({ id: option.id, kind: option.kind, recipeId: option.recipeId })).sort((a, b) => a.id.localeCompare(b.id))),
    name: "Helado personalizado",
    description: selected.map((option) => option.name).join(" · "),
    price: optionTotal(selected),
    demo: selected.some((option) => option.demo),
    fingerprint: selected.map((option) => option.id).sort(),
  };
}

export async function changeCart(database: Client, cartId: string, mutation: CartMutation) {
  await currentTaxBps(database);

  if (mutation.action === "remove") {
    const result = await database.execute({
      sql: "DELETE FROM cart_items WHERE cart_id = ? AND line_key = ?", args: [cartId, mutation.key],
    });
    if (!result.rowsAffected) throw new CartConflict("Este ítem ya no está en el carrito.");
    return getCart(database, cartId);
  }

  if (mutation.action === "set-quantity") {
    const { rows: [stored] } = await database.execute({
      sql: "SELECT product_id, configuration, unit_price_cents, quantity FROM cart_items WHERE cart_id = ? AND line_key = ?",
      args: [cartId, mutation.key],
    });
    if (!stored) throw new CartConflict("Este ítem ya no está en el carrito.");

    if (mutation.quantity > Number(stored.quantity)) {
      const configuration = stored.configuration ? JSON.parse(String(stored.configuration)) as { id: string; kind: string }[] : [];
      const previous = parseCartMutation(stored.product_id ? {
        action: "add-product",
        productId: stored.product_id,
        quantity: mutation.quantity,
      } : {
        action: "add-custom",
        presentation: configuration.find((option) => option.kind === "presentation")?.id,
        flavor: configuration.find((option) => option.kind === "flavor")?.id,
        toppings: configuration.filter((option) => option.kind === "topping").map((option) => option.id),
        quantity: mutation.quantity,
      });

      if (!previous || (previous.action !== "add-product" && previous.action !== "add-custom")) {
        throw new CartConflict("Vuelve a agregar este ítem para actualizar su configuración.");
      }
      const current = await resolveLine(previous);
      if (current.price !== Number(stored.unit_price_cents) ||
        (typeof stored.configuration === "string" && current.configuration !== stored.configuration)) {
        throw new CartConflict("El precio o la receta cambió. Vuelve a agregar este ítem.");
      }
    }

    const result = await database.execute({
      sql: "UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND line_key = ? AND quantity = ?",
      args: [mutation.quantity, cartId, mutation.key, stored.quantity],
    });
    if (!result.rowsAffected) throw new CartConflict("El carrito cambió. Actualiza la página e inténtalo de nuevo.");
    return getCart(database, cartId);
  }

  const line = await resolveLine(mutation);
  const key = createHash("sha256")
    .update(JSON.stringify([mutation.action, line.fingerprint, line.price, line.demo, line.configuration]))
    .digest("hex");

  const [, inserted] = await database.batch([
    { sql: "INSERT INTO carts(id) VALUES (?) ON CONFLICT(id) DO NOTHING", args: [cartId] },
    {
      sql: `INSERT INTO cart_items(cart_id, line_key, product_id, configuration, name, description, unit_price_cents, quantity, is_demo)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM cart_items WHERE cart_id = ? AND line_key = ?)
           OR (SELECT COUNT(*) FROM cart_items WHERE cart_id = ?) < ?
        ON CONFLICT(cart_id, line_key) DO UPDATE SET quantity = cart_items.quantity + excluded.quantity
          WHERE cart_items.quantity + excluded.quantity <= 99`,
      args: [cartId, key, line.productId, line.configuration, line.name, line.description, line.price,
        mutation.quantity, Number(line.demo), cartId, key, cartId, maxLines],
    },
  ], "write");

  if (!inserted.rowsAffected) {
    throw new CartConflict("Has alcanzado el límite de cantidad o de productos del carrito.");
  }

  return getCart(database, cartId);
}
