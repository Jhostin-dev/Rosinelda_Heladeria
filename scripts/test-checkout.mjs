import { randomInt as identityRandomInt } from "node:crypto";
function syntheticIdentity() {
  const prefix = "00" + String(identityRandomInt(6_000_000)).padStart(7, "0");
  const sum = [...prefix].reduce((total, digit, index) => { const n = Number(digit) * (index % 2 ? 1 : 2); return total + (n > 9 ? n - 9 : n); }, 0);
  return prefix + ((10 - sum % 10) % 10);
}
const syntheticNumber = syntheticIdentity();
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";
import { loginStaffRequest } from "./staff-login.mjs";

assert(process.argv.includes("--demo"), "La prueba escribe pedidos ficticios. Usa una base de demostración y añade --demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");
const db = openDatabase();
assert(db, "Configura las variables privadas de Turso Cloud.");

const testEmail = "checkout.prueba@demo.rosinelda";
const testPassword = "Rosinelda2026!";
const testName = "Cliente de Checkout";
const guestEmail = "invitado.checkout@demo.rosinelda";
const guestName = "Invitado de Checkout";
const demoEmail = "cliente@demo.rosinelda";
const demoPassword = "Rosinelda2026!";
const tempBranch = "demo-local-checkout-test";
const screenshots = process.env.CHECKOUT_SCREENSHOTS_DIR;
const cartIds = new Set();

const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
const branchStock = async (branchId) => Object.fromEntries((await query(`SELECT ingredient_id,available_quantity
  FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id IN ('demo-vaso','demo-vainilla','demo-salsa')
  ORDER BY ingredient_id`, [branchId])).map((row) => [row.ingredient_id, row.available_quantity]));

function placeholders(count) {
  return new Array(count).fill("?").join(",");
}

async function cleanup() {
  const customers = await query(`SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  const customerIds = customers.map((row) => String(row.id));
  const orders = await query(`SELECT id FROM public_orders WHERE guest_email=? ${customerIds.length ? "OR customer_id IN (" + placeholders(customerIds.length) + ")" : ""}`,
    [guestEmail, ...customerIds]);
  const orderIds = orders.map((row) => String(row.id));
  const movements = orderIds.length
    ? await query(`SELECT movement_id FROM public_order_stock_movements WHERE order_id IN (${placeholders(orderIds.length)})`, orderIds)
    : [];
  const movementIds = movements.map((row) => String(row.movement_id));
  const emailHash = createHash("sha256").update("rosinelda-customer-login:" + testEmail).digest("hex");

  const tx = await db.transaction("write");
  try {
    if (orderIds.length) {
      const slots = placeholders(orderIds.length);
      await tx.execute({ sql: `DELETE FROM public_order_stock_movements WHERE order_id IN (${slots})`, args: orderIds });
      if (movementIds.length) {
        await tx.execute({ sql: `DELETE FROM stock_movements WHERE id IN (${placeholders(movementIds.length)})`, args: movementIds });
      }
      await tx.execute({ sql: `DELETE FROM public_order_events WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM public_order_payments WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM public_order_loyalty_entries WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM public_order_item_recipes WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM public_order_items WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM public_orders WHERE id IN (${slots})`, args: orderIds });
    }
    if (customerIds.length) {
      const slots = placeholders(customerIds.length);
      await tx.execute({ sql: `DELETE FROM customer_sessions WHERE customer_id IN (${slots})`, args: customerIds });
      await tx.execute({ sql: `DELETE FROM customer_accounts WHERE customer_id IN (${slots})`, args: customerIds });
      await tx.execute({ sql: `DELETE FROM customers WHERE id IN (${slots})`, args: customerIds });
    }
    await tx.execute({ sql: "DELETE FROM branches WHERE id=?", args: [tempBranch] });
    await tx.execute({ sql: "DELETE FROM customer_login_attempts WHERE email_hash=?", args: [emailHash] });
    await tx.execute({ sql: "DELETE FROM customer_registration_attempts WHERE email_hash=?", args: [emailHash] });
    if (cartIds.size) {
      const ids = [...cartIds];
      await tx.execute({ sql: `DELETE FROM cart_items WHERE cart_id IN (${placeholders(ids.length)})`, args: ids });
      await tx.execute({ sql: `DELETE FROM carts WHERE id IN (${placeholders(ids.length)})`, args: ids });
    }
    await tx.commit();
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }
}

async function call(context, path, status, data) {
  const response = data === undefined
    ? await context.request.get(path)
    : await context.request.post(path, { data });
  assert.equal(response.status(), status, path + " debe responder HTTP " + status);
  return response.json().catch(() => null);
}

async function cartId(context) {
  const cookies = await context.cookies();
  const cookie = cookies.find((item) => item.name === "rosinelda_cart");
  if (cookie) cartIds.add(cookie.value);
  return cookie?.value;
}

async function addProduct(context) {
  await call(context, "/api/carrito", 200, { action: "add-product", productId: "demo-copa-rosinelda", quantity: 1 });
  await cartId(context);
  return call(context, "/api/carrito", 200);
}

async function checkout(context, cart, data) {
  return context.request.post("/api/pedidos", {
    data: {
      key: randomUUID(),
      branchId: "demo-local-1",
      fulfillment: "pickup",
      paymentMethod: "card",
      expectedTotal: cart.total,
      ...data,
    },
  });
}

async function screen(page, file) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, file), fullPage: true });
}

let browser;
let stage = "preparación";
try {
  stage = "limpieza inicial";
  await cleanup();

  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const customerContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  await call(customerContext, "/api/cuenta", 200, {
    action: "register", identity: syntheticNumber, name: testName, email: testEmail, password: testPassword,
  });
  const [customerRow] = await query(`SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  const customerId = String(customerRow.id);
  stage = "carrito y precio recalculado";
  const firstCart = await addProduct(customerContext);
  const firstCartId = await cartId(customerContext);
  await db.execute({ sql: "UPDATE cart_items SET unit_price_cents=1 WHERE cart_id=?", args: [firstCartId] });
  const tampered = await checkout(customerContext, firstCart, { expectedTotal: 1 });
  assert.equal(tampered.status(), 409);

  stage = "sucursal sin existencias";
  await db.execute({ sql: "INSERT INTO branches(id,organization_id,code,name) VALUES (?, 'demo-rosinelda', 'T02', 'Local sin stock')", args: [tempBranch] });
  const emptyBranch = await checkout(customerContext, firstCart, { branchId: tempBranch });
  assert.equal(emptyBranch.status(), 409);
  assert.match((await emptyBranch.json()).error, /existencias/i);

  stage = "pedido de cliente registrado";
  const firstKey = randomUUID();
  const firstOrderResponse = await checkout(customerContext, firstCart, { key: firstKey });
  assert.equal(firstOrderResponse.status(), 200);
  const firstOrder = (await firstOrderResponse.json()).order;
  assert.match(firstOrder.code, /^PED-/);
  assert.equal(firstOrder.status, "pending");
  assert.equal(firstOrder.total, firstCart.total);
  const [firstLine] = await query(`SELECT unit_price_cents FROM public_order_items WHERE order_id=?`, [firstOrder.id]);
  assert.equal(firstLine.unit_price_cents, 450);
  const emptyCart = await call(customerContext, "/api/carrito", 200);
  assert.equal(emptyCart.items.length, 0);

  stage = "idempotencia del pedido";
  const repeated = await customerContext.request.post("/api/pedidos", {
    data: {
      key: firstKey,
      branchId: "demo-local-1",
      fulfillment: "pickup",
      paymentMethod: "card",
      expectedTotal: firstCart.total,
    },
  });
  assert.equal(repeated.status(), 200);
  assert.equal((await repeated.json()).order.code, firstOrder.code);
  const [sameOrders] = await query("SELECT COUNT(*) AS count FROM public_orders WHERE order_key=?", [firstKey]);
  assert.equal(sameOrders.count, 1);

  stage = "confirmación y transiciones en caja";
  const cashierContext = await browser.newContext({ baseURL: base.origin });
  await loginStaffRequest(cashierContext, "cashier");
  const kitchenContext = process.env.DEMO_KITCHEN_EMAIL && process.env.DEMO_KITCHEN_PASSWORD
    ? await browser.newContext({ baseURL: base.origin }) : null;
  assert(kitchenContext, "Configura el rol de Cocina para probar el flujo de preparación.");
  await loginStaffRequest(kitchenContext, "kitchen");
  const beforeStock = await branchStock("demo-local-1");
  const staffList = await call(cashierContext, "/api/caja/pedidos", 200);
  assert(staffList.orders.some((order) => order.code === firstOrder.code));
  const confirmed = await call(cashierContext, "/api/caja/pedidos/" + firstOrder.id, 200, { action: "confirm" });
  assert.equal(confirmed.order.status, "confirmed");
  const afterConfirmStock = await branchStock("demo-local-1");
  assert.equal(afterConfirmStock["demo-vaso"], beforeStock["demo-vaso"] - 1);
  assert.equal(afterConfirmStock["demo-vainilla"], beforeStock["demo-vainilla"] - 80);
  assert.equal(afterConfirmStock["demo-salsa"], beforeStock["demo-salsa"] - 12);
  const [pointsAfterConfirm] = await query("SELECT points FROM loyalty_available_balances WHERE customer_id=?", [customerId]);
  assert.equal(pointsAfterConfirm.points, 1);
  const [firstStamp] = await query("SELECT COUNT(*) AS count FROM public_order_loyalty_entries WHERE order_id=? AND kind='earn'", [firstOrder.id]);
  assert.equal(firstStamp.count, 1);
  assert.equal((await call(cashierContext, "/api/caja/pedidos/" + firstOrder.id, 409, { action: "ready" })).error !== undefined, true);
  assert.equal((await call(kitchenContext, "/api/caja/pedidos/" + firstOrder.id, 200, { action: "preparing" })).order.status, "preparing");
  await call(cashierContext, "/api/caja/pedidos/" + firstOrder.id, 403, { action: "ready" });
  assert.equal((await call(kitchenContext, "/api/caja/pedidos/" + firstOrder.id, 200, { action: "ready" })).order.status, "ready");
  assert.equal((await call(cashierContext, "/api/caja/pedidos/" + firstOrder.id, 200, { action: "delivered" })).order.status, "delivered");
  assert.equal((await cashierContext.request.post("/api/caja/pedidos/" + firstOrder.id, { data: { action: "preparing" } })).status(), 409);

  stage = "pedido de invitado y seguimiento público";
  const guestContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const guestCart = await addProduct(guestContext);
  const deliveryNote = "Referencia ficticia de entrega para auditoría";
  const guestCheckout = await checkout(guestContext, guestCart, { guestName, guestEmail, fulfillment: "delivery", deliveryNote });
  assert.equal(guestCheckout.status(), 200);
  const guestOrder = (await guestCheckout.json()).order;
  assert.equal(guestOrder.customerId, null);
  if (kitchenContext) {
    for (const action of ["confirm", "cancel", "delivered"]) {
      assert.equal((await kitchenContext.request.post("/api/caja/pedidos/" + guestOrder.id, { data: { action } })).status(), 403);
    }
  }
  const guestPage = await guestContext.newPage();
  await guestPage.goto("/pedido/" + guestOrder.code);
  await guestPage.getByRole("heading", { name: guestOrder.code }).waitFor();
  for (const privateValue of [guestName, guestEmail, deliveryNote]) {
    assert.equal(await guestPage.getByText(privateValue, { exact: true }).count(), 0);
    assert.equal((await guestPage.content()).includes(privateValue), false);
  }
  assert(await guestPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(guestPage, "checkout-seguimiento-movil.webp");

  stage = "aislamiento de sucursal para cajero";
  await addProduct(customerContext);
  const local2Cart = await call(customerContext, "/api/carrito", 200);
  const local2Response = await checkout(customerContext, local2Cart, { branchId: "demo-local-2" });
  assert.equal(local2Response.status(), 200);
  const local2Order = (await local2Response.json()).order;
  const cashierList = await call(cashierContext, "/api/caja/pedidos", 200);
  assert.equal(cashierList.orders.some((order) => order.id === local2Order.id), false);
  assert.equal((await cashierContext.request.post("/api/caja/pedidos/" + local2Order.id, { data: { action: "confirm" } })).status(), 403);
  const adminContext = await browser.newContext({ baseURL: base.origin });
  await loginStaffRequest(adminContext, "admin");
  const adminList = await call(adminContext, "/api/caja/pedidos", 200);
  assert(adminList.orders.some((order) => order.id === local2Order.id));
  assert.equal((await call(adminContext, "/api/caja/pedidos/" + local2Order.id, 200, { action: "cancel" })).order.status, "cancelled");
  assert.equal((await call(adminContext, "/api/caja/pedidos/" + guestOrder.id, 200, { action: "cancel" })).order.status, "cancelled");

  stage = "cancelación con restauración de inventario";
  await addProduct(customerContext);
  const cancelCart = await call(customerContext, "/api/carrito", 200);
  const cancelResponse = await checkout(customerContext, cancelCart);
  assert.equal(cancelResponse.status(), 200);
  const cancelOrder = (await cancelResponse.json()).order;
  await call(cashierContext, "/api/caja/pedidos/" + cancelOrder.id, 200, { action: "confirm" });
  const afterCancelConfirm = await branchStock("demo-local-1");
  assert.equal(afterCancelConfirm["demo-vaso"], afterConfirmStock["demo-vaso"] - 1);
  assert.equal((await call(adminContext, "/api/caja/pedidos/" + cancelOrder.id, 200, { action: "cancel" })).order.status, "cancelled");
  assert.deepEqual(await branchStock("demo-local-1"), afterConfirmStock);
  const [pointsAfterCancel] = await query("SELECT points FROM loyalty_available_balances WHERE customer_id=?", [customerId]);
  assert.equal(pointsAfterCancel.points, 1);
  const [cancelStamps] = await query(`SELECT
    (SELECT COUNT(*) FROM public_order_loyalty_entries WHERE order_id=? AND kind='earn') AS earn,
    (SELECT COUNT(*) FROM public_order_loyalty_entries WHERE order_id=? AND kind='reverse') AS reverse`,
  [cancelOrder.id, cancelOrder.id]);
  assert.deepEqual({ ...cancelStamps }, { earn: 1, reverse: 1 });

  stage = "cuenta del cliente y aislamiento";
  const customerPage = await customerContext.newPage();
  customerPage.setDefaultTimeout(10000);
  await customerPage.goto("/mis-pedidos");
  await customerPage.getByText(firstOrder.code, { exact: true }).waitFor();
  await customerPage.getByText("Entregado", { exact: false }).waitFor();
  await screen(customerPage, "checkout-mis-pedidos.webp");
  const otherContext = await browser.newContext({ baseURL: base.origin });
  await call(otherContext, "/api/cuenta", 200, { action: "login", email: demoEmail, password: demoPassword });
  const otherPage = await otherContext.newPage();
  await otherPage.goto("/mis-pedidos");
  assert.equal((await otherPage.content()).includes(firstOrder.code), false);
  await otherContext.close();

  stage = "checkout desde la interfaz";
  await addProduct(customerContext);
  await customerPage.goto("/checkout");
  await customerPage.getByRole("heading", { name: "Confirma tu pedido" }).waitFor();
  await customerPage.getByLabel("Modalidad").selectOption("pickup");
  await customerPage.getByLabel("Forma de pago").selectOption("card");
  await Promise.all([
    customerPage.waitForURL("**/pedido/PED-*"),
    customerPage.getByRole("button", { name: "Confirmar pedido" }).click(),
  ]);
  await customerPage.getByText("Pendiente de confirmación", { exact: true }).first().waitFor();
  await screen(customerPage, "checkout-confirmacion.webp");

  stage = "panel de pedidos en caja";
  const ordersPage = await cashierContext.newPage();
  ordersPage.setDefaultTimeout(10000);
  await ordersPage.goto("/caja/pedidos");
  await ordersPage.getByRole("heading", { name: "Pedidos", exact: true }).waitFor();
  await ordersPage.getByText(firstOrder.code, { exact: false }).first().waitFor();
  assert(await ordersPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(ordersPage, "checkout-pedidos-caja.webp");

  await adminContext.close();
  await cashierContext.close();
  await kitchenContext?.close();
  await guestContext.close();
  await customerContext.close();
  console.log("Turso Cloud: pedido registrado, precio recalculado, invitado, stock, idempotencia, transiciones, aislamiento de sucursal, cancelación, historial y checkout móvil verificados.");
} catch (error) {
  console.error("La prueba falló en " + stage + ".");
  if (error instanceof Error) console.error(error.message.replaceAll(testPassword, "[oculto]").replaceAll(demoPassword, "[oculto]").split("\n").slice(0, 8).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("No se pudo limpiar la prueba de checkout: " + (error instanceof Error ? error.message : String(error)));
  }
  await browser?.close();
  db.close();
}
