import assert from "node:assert/strict";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

assert(process.argv.includes("--demo"), "Ejecuta la prueba solo con una base remota de demostración y añade --demo.");
const database = openDatabase();
if (!database) {
  console.error("Prueba remota pendiente: faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");
  process.exit(1);
}

const base = new URL(process.argv.find((argument) => /^https?:\/\//.test(argument)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o un servidor local.");
let cookie;

async function request(path, { data, session = cookie, status = 200 } = {}) {
  const headers = {};
  if (session) headers.Cookie = session;
  if (data) {
    headers["Content-Type"] = "application/json";
    headers.Origin = base.origin;
  }
  const response = await fetch(new URL(path, base), {
    method: data ? "POST" : "GET",
    headers,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    if (error.cause?.code === "ECONNREFUSED") {
      console.error("Next.js no responde en " + base.origin + ". Ejecuta npm.cmd run dev y usa la URL Local que indique.");
      process.exit(1);
    }
    throw error;
  });
  assert.equal(response.status, status, path + " debe responder con HTTP " + status);
  return response;
}

try {
  const fixtures = await database.execute(`
    SELECT 1 FROM products WHERE id = 'demo-copa-rosinelda' AND is_demo = 1 AND active = 1 AND featured = 1
  `);
  assert.equal(fixtures.rows.length, 1, "El producto activo del seed debe existir en la base remota.");
  for (const path of ["/", "/catalogo"]) {
    const html = await (await request(path)).text();
    assert.doesNotMatch(html, /Demostraci[oó]n/, "El producto demo no debe aparecer en público.");
    assert.match(html, /Copa Rosinelda/);
  }

  const builder = await (await request("/constructor")).text();
  for (const option of ["Copa", "Vainilla", "Chispas"]) assert.match(builder, new RegExp(option));

  const crossOrigin = await fetch(new URL("/api/carrito", base), {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://example.invalid" },
    body: "{}",
  });
  assert.equal(crossOrigin.status, 403, "Se debe rechazar un origen externo.");

  const selection = {
    action: "add-custom", presentation: "demo-copa", flavor: "demo-vainilla", toppings: ["demo-chispas"], quantity: 1,
  };
  assert.deepEqual((await (await request("/api/carrito")).json()).items, []);
  await request("/api/carrito", { data: { ...selection, quantity: 1.5 }, status: 400 });
  await request("/api/carrito", { data: { ...selection, toppings: ["demo-chispas", "demo-chispas"] }, status: 400 });
  await request("/api/carrito", { data: { ...selection, flavor: "demo-copa" }, status: 409 });
  await request("/api/carrito", { data: { action: "add-product", productId: "demo-inexistente", quantity: 1 }, status: 409 });

  // El importe enviado por el navegador no interviene en el precio persistido.
  const added = await request("/api/carrito", { data: { ...selection, unitPriceInCents: 1 } });
  const cookieHeader = added.headers.get("set-cookie");
  assert.match(cookieHeader ?? "", /HttpOnly/i);
  cookie = cookieHeader.split(";")[0];
  const cartId = cookie.split("=")[1];
  const cart = await added.json();
  assert.equal(cart.items.length, 1);
  const [line] = cart.items;
  assert.equal(line.unitPriceInCents, 325);
  assert.equal(line.quantity, 1);
  assert.equal(line.demo, true);
  assert.match(line.description, /Copa · Vainilla · Chispas/);
  assert.equal(cart.subtotal, 325);
  assert.equal(cart.tax, Math.round(325 * cart.taxBps / 10_000));
  assert.equal(cart.total, cart.subtotal + cart.tax);

  const saved = await database.execute({
    sql: "SELECT configuration, unit_price_cents FROM cart_items WHERE cart_id = ? AND line_key = ?",
    args: [cartId, line.key],
  });
  assert.equal(saved.rows[0]?.unit_price_cents, 325, "La aplicación y la prueba deben apuntar a la misma base remota.");
  const configuration = JSON.parse(saved.rows[0].configuration);
  assert.deepEqual(configuration.map((option) => option.recipeId).sort(), ["demo-rec-chispas", "demo-rec-copa", "demo-rec-vainilla"]);

  const product = await (await request("/api/carrito", {
    data: { action: "add-product", productId: "demo-copa-rosinelda", quantity: 1 },
  })).json();
  assert.equal(product.subtotal, 775);

  const updated = await (await request("/api/carrito", {
    data: { action: "set-quantity", key: line.key, quantity: 2 },
  })).json();
  assert.equal(updated.items.find((item) => item.key === line.key)?.quantity, 2);
  assert.equal(updated.subtotal, 1100);
  assert.equal(updated.total, 1100 + Math.round(1100 * updated.taxBps / 10_000));

  const otherSession = await (await request("/api/carrito", { session: null })).json();
  assert.deepEqual(otherSession.items, []);
  await request("/api/carrito", { session: null, data: { action: "remove", key: line.key }, status: 409 });

  const reopened = await (await request("/api/carrito")).json();
  assert.equal(reopened.items.length, 2);
  const removed = await (await request("/api/carrito", { data: { action: "remove", key: line.key } })).json();
  assert.equal(removed.subtotal, 450);
  const empty = await (await request("/api/carrito", { data: { action: "remove", key: removed.items[0].key } })).json();
  assert.deepEqual(empty.items, []);
  assert.equal(empty.total, 0);

  console.log("Turso Cloud: catálogo, constructor, recetas, carrito, IVA y aislamiento verificados.");
} finally {
  database.close();
}
