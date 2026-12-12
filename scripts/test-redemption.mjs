import { randomInt as identityRandomInt } from "node:crypto";
function syntheticIdentity() {
  const prefix = "00" + String(identityRandomInt(10_000_000)).padStart(7, "0");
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

assert(process.argv.includes("--demo"), "La prueba escribe canjes ficticios. Usa una base de demostración y añade --demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");
const adminCode = process.env.POS_ADMIN_CODE;
const cashierCode = process.env.POS_CASHIER_CODE;
assert(adminCode?.length >= 16, "Configura POS_ADMIN_CODE para ejecutar la prueba.");
assert(cashierCode?.length >= 16, "Configura POS_CASHIER_CODE para ejecutar la prueba.");
const db = openDatabase();
assert(db, "Configura las variables privadas de Turso Cloud.");

const testEmail = "recompensa.prueba@demo.rosinelda";
const testPassword = "Rosinelda2026!";
const testName = "Cliente de Canje";
const demoEmail = "cliente@demo.rosinelda";
const demoPassword = "Rosinelda2026!";
const tempBranch = "demo-local-prueba-canje";
const screenshots = process.env.REDEMPTION_SCREENSHOTS_DIR;

const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
const branchStock = async (branchId) => Object.fromEntries((await query(`SELECT ingredient_id,available_quantity
  FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id IN ('demo-vaso','demo-vainilla','demo-salsa')
  ORDER BY ingredient_id`, [branchId])).map((row) => [row.ingredient_id, row.available_quantity]));

function placeholders(count) {
  return new Array(count).fill("?").join(",");
}

async function cleanup() {
  const [customer] = await query(`SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  const emailHash = createHash("sha256").update("rosinelda-customer-login:" + testEmail).digest("hex");
  if (!customer) {
    await db.execute({ sql: "DELETE FROM branches WHERE id=?", args: [tempBranch] });
    await db.execute({ sql: "DELETE FROM customer_login_attempts WHERE email_hash=?", args: [emailHash] });
    await db.execute({ sql: "DELETE FROM customer_registration_attempts WHERE email_hash=?", args: [emailHash] });
    return;
  }
  const customerId = String(customer.id);
  const requests = await query("SELECT id FROM loyalty_redemption_requests WHERE customer_id=?", [customerId]);
  const requestIds = requests.map((row) => String(row.id));
  const redemptions = requestIds.length
    ? await query(`SELECT id FROM loyalty_redemptions WHERE request_id IN (${placeholders(requestIds.length)})`, requestIds)
    : [];
  const redemptionIds = redemptions.map((row) => String(row.id));
  const movements = redemptionIds.length
    ? await query(`SELECT movement_id FROM loyalty_redemption_movements WHERE redemption_id IN (${placeholders(redemptionIds.length)})`, redemptionIds)
    : [];
  const movementIds = movements.map((row) => String(row.movement_id));
  const orders = await query("SELECT id FROM orders WHERE customer_id=?", [customerId]);
  const orderIds = orders.map((row) => String(row.id));

  const tx = await db.transaction("write");
  try {
    if (redemptionIds.length) {
      await tx.execute({ sql: `DELETE FROM loyalty_redemption_movements WHERE redemption_id IN (${placeholders(redemptionIds.length)})`, args: redemptionIds });
    }
    if (movementIds.length) {
      await tx.execute({ sql: `DELETE FROM stock_movements WHERE id IN (${placeholders(movementIds.length)})`, args: movementIds });
    }
    if (requestIds.length) {
      await tx.execute({ sql: `DELETE FROM loyalty_redemption_audit WHERE request_id IN (${placeholders(requestIds.length)})`, args: requestIds });
    }
    if (redemptionIds.length) {
      await tx.execute({ sql: `DELETE FROM loyalty_redemptions WHERE id IN (${placeholders(redemptionIds.length)})`, args: redemptionIds });
    }
    await tx.execute({ sql: "DELETE FROM loyalty_redemption_requests WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM loyalty_entries WHERE customer_id=?", args: [customerId] });
    if (orderIds.length) {
      await tx.execute({ sql: `DELETE FROM orders WHERE id IN (${placeholders(orderIds.length)})`, args: orderIds });
    }
    await tx.execute({ sql: "DELETE FROM customer_sessions WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM customer_accounts WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM customers WHERE id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM branches WHERE id=?", args: [tempBranch] });
    await tx.execute({ sql: "DELETE FROM customer_login_attempts WHERE email_hash=?", args: [emailHash] });
    await tx.execute({ sql: "DELETE FROM customer_registration_attempts WHERE email_hash=?", args: [emailHash] });
    await tx.commit();
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }
}

async function screen(page, file) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, file), fullPage: true });
}

async function request(context, path, status, data) {
  const response = data === undefined ? await context.request.get(path) : await context.request.post(path, { data });
  assert.equal(response.status(), status, path + " debe responder HTTP " + status);
  return response.json();
}

async function addPoints(customerId, suffix, points = 10) {
  const orderId = "redemption-order-" + suffix;
  await db.execute({
    sql: `INSERT INTO orders(id,checkout_key,customer_id,staff_id,status,tax_rate_id,tax_bps,
      subtotal_cents,discount_cents,tax_cents,total_cents)
      VALUES (?,?,?,'demo-pos-admin','paid','demo-pos-iva',1500,0,0,0,0)`,
    args: [orderId, orderId, customerId],
  });
  await db.execute({
    sql: `INSERT INTO loyalty_entries(id,request_key,order_id,customer_id,kind,points_delta)
      VALUES (?,?,?,?,'earn',?)`,
    args: ["redemption-earn-" + suffix, "redemption-earn-" + suffix, orderId, customerId, points],
  });
}

let browser;
let stage = "preparación";
try {
  stage = "limpieza inicial";
  await cleanup();

  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const customerContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  const registration = await request(customerContext, "/api/cuenta", 200, {
    action: "register", identity: syntheticNumber, name: testName, email: testEmail, password: testPassword,
  });
  const customer = registration.customer;
  assert.match(customer.accountCode, /^ROS-[A-Z0-9]{6}$/);
  const [customerRow] = await query(`SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  const customerId = String(customerRow.id);

  stage = "cliente sin sellos y catálogo de recompensas";
  const empty = await request(customerContext, "/api/cuenta/recompensas", 200);
  assert.equal(empty.points, 0);
  assert(empty.rewards.some((reward) => reward.id === "demo-recompensa-helado" && !reward.available));
  assert(empty.branches.some((branch) => branch.id === "demo-local-1"));
  await request(customerContext, "/api/cuenta/recompensas", 409, {
    action: "request", rewardId: "demo-recompensa-helado", branchId: "demo-local-1", key: randomUUID(),
  });

  stage = "cliente con diez sellos";
  await addPoints(customerId, "a");
  const funded = await request(customerContext, "/api/cuenta/recompensas", 200);
  assert.equal(funded.points, 10);
  assert(funded.rewards.some((reward) => reward.id === "demo-recompensa-helado" && reward.available));

  stage = "solicitud en Local 2 y aislamiento de cajero";
  const local2Stock = await branchStock("demo-local-2");
  const requestA = (await request(customerContext, "/api/cuenta/recompensas", 200, {
    action: "request", rewardId: "demo-recompensa-helado", branchId: "demo-local-2", key: randomUUID(),
  })).request;
  assert.equal(requestA.status, "pending");
  assert.match(requestA.code, /^REC-/);
  assert.equal((await branchStock("demo-local-2"))["demo-vaso"], local2Stock["demo-vaso"]);

  const cashierContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  await request(cashierContext, "/api/caja", 200, { action: "login", code: cashierCode });
  await request(cashierContext, "/api/caja/recompensas?codigo=" + requestA.code, 403);

  const adminContext = await browser.newContext({ baseURL: base.origin });
  await request(adminContext, "/api/caja", 200, { action: "login", code: adminCode });
  const adminLookup = await request(adminContext, "/api/caja/recompensas?codigo=" + requestA.code, 200);
  assert.equal(adminLookup.request.accountCode, customer.accountCode);
  assert.equal(adminLookup.request.branchId, "demo-local-2");

  stage = "cancelación de la solicitud";
  await request(customerContext, "/api/cuenta/recompensas", 200, { action: "cancel", requestId: requestA.id, key: randomUUID() });
  const cancelled = (await request(customerContext, "/api/cuenta/recompensas", 200)).requests.find((item) => item.id === requestA.id);
  assert.equal(cancelled.status, "cancelled");
  assert.equal((await branchStock("demo-local-2"))["demo-vaso"], local2Stock["demo-vaso"]);

  stage = "solicitud en Local 1 y panel del cliente";
  const local1Stock = await branchStock("demo-local-1");
  const requestB = (await request(customerContext, "/api/cuenta/recompensas", 200, {
    action: "request", rewardId: "demo-recompensa-helado", branchId: "demo-local-1", key: randomUUID(),
  })).request;
  assert.equal(requestB.status, "pending");
  const duplicatePending = await customerContext.request.post("/api/cuenta/recompensas", {
    data: { action: "request", rewardId: "demo-recompensa-helado", branchId: "demo-local-1", key: randomUUID() },
  });
  assert.equal(duplicatePending.status(), 409);

  const customerPage = await customerContext.newPage();
  customerPage.setDefaultTimeout(10000);
  await customerPage.goto("/mis-recompensas");
  await customerPage.getByRole("heading", { name: "Solicitar mi recompensa" }).waitFor();
  await customerPage.getByText(requestB.code, { exact: true }).first().waitFor();
  await screen(customerPage, "recompensas-cliente.webp");
  await customerPage.setViewportSize({ width: 390, height: 844 });
  await customerPage.reload();
  await customerPage.getByRole("heading", { name: "Solicitar mi recompensa" }).waitFor();
  await screen(customerPage, "recompensas-cliente-movil.webp");
  await customerPage.setViewportSize({ width: 1440, height: 1080 });

  stage = "confirmación desde la caja";
  const cashierPage = await cashierContext.newPage();
  cashierPage.setDefaultTimeout(10000);
  await cashierPage.goto("/caja");
  await cashierPage.getByRole("heading", { name: "Productos", exact: true }).waitFor();
  await cashierPage.getByRole("link", { name: "Recompensas" }).click();
  const redemptionRegion = cashierPage.getByRole("region", { name: "Canje de recompensas" });
  await redemptionRegion.getByRole("heading", { name: "Canje de recompensas" }).waitFor();
  await redemptionRegion.getByLabel("Código de solicitud").fill(requestB.code);
  await redemptionRegion.getByRole("button", { name: "Buscar" }).click();
  await redemptionRegion.getByRole("heading", { name: "Helado gratis del Club Rosinelda" }).waitFor();
  const completed = cashierPage.waitForResponse((response) => response.url().endsWith("/api/caja/recompensas")
    && response.request().method() === "POST");
  await redemptionRegion.getByRole("button", { name: "Confirmar canje" }).click();
  const confirmation = await completed;
  const confirmationBody = confirmation.request().postDataJSON();
  const confirmed = await confirmation.json();
  assert.equal(confirmation.status(), 200);
  assert.equal(confirmed.request.status, "confirmed");
  assert.match(confirmed.request.redemptionId, /^[a-f0-9-]{36}$/);
  await redemptionRegion.getByText("Canje confirmado. El inventario y los sellos se actualizaron.").waitFor();
  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await redemptionRegion.screenshot({ path: join(screenshots, "recompensas-caja.webp") });
  }

  stage = "idempotencia y doble canje";
  const repeated = await request(cashierContext, "/api/caja/recompensas", 200, {
    action: "confirm", code: requestB.code, key: confirmationBody.key,
  });
  assert.equal(repeated.request.redemptionId, confirmed.request.redemptionId);
  const double = await cashierContext.request.post("/api/caja/recompensas", {
    data: { action: "confirm", code: requestB.code, key: randomUUID() },
  });
  assert.equal(double.status(), 409);

  stage = "inventario, sellos y auditoría";
  const afterStock = await branchStock("demo-local-1");
  assert.equal(afterStock["demo-vaso"], local1Stock["demo-vaso"] - 1);
  assert.equal(afterStock["demo-vainilla"], local1Stock["demo-vainilla"] - 80);
  assert.equal(afterStock["demo-salsa"], local1Stock["demo-salsa"] - 12);
  const [balance] = await query("SELECT points FROM loyalty_available_balances WHERE customer_id=?", [customerId]);
  assert.equal(balance.points, 0);
  const [savedRequest] = await query("SELECT status,confirmed_at,confirmed_by FROM loyalty_redemption_requests WHERE id=?", [requestB.id]);
  assert.equal(savedRequest.status, "confirmed");
  assert(savedRequest.confirmed_at);
  assert.equal(savedRequest.confirmed_by, "demo-pos-cashier");
  const [redemptionCount] = await query("SELECT COUNT(*) AS count FROM loyalty_redemptions WHERE request_id=?", [requestB.id]);
  assert.equal(redemptionCount.count, 1);
  const [movementCount] = await query("SELECT COUNT(*) AS count FROM loyalty_redemption_movements WHERE redemption_id=?", [confirmed.request.redemptionId]);
  assert.equal(movementCount.count, 3);
  const [saleArtifacts] = await query(`SELECT
    (SELECT COUNT(*) FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.customer_id=?) AS payments,
    (SELECT COUNT(*) FROM invoices i JOIN orders o ON o.id=i.order_id WHERE o.customer_id=?) AS invoices`,
  [customerId, customerId]);
  assert.deepEqual({ ...saleArtifacts }, { payments: 0, invoices: 0 });
  const auditA = await query("SELECT event_type FROM loyalty_redemption_audit WHERE request_id=? ORDER BY event_type", [requestA.id]);
  assert.deepEqual(auditA.map((row) => row.event_type), ["cancelled", "requested"]);
  const auditB = await query("SELECT event_type FROM loyalty_redemption_audit WHERE request_id=? ORDER BY event_type", [requestB.id]);
  assert.deepEqual(auditB.map((row) => row.event_type), ["confirmed", "requested"]);

  stage = "vista del cliente después del canje";
  await customerPage.goto("/mis-recompensas");
  await customerPage.getByText("Canjeada", { exact: false }).waitFor();
  await customerPage.getByText("0 de 10 sellos", { exact: true }).waitFor();

  stage = "stock insuficiente y rollback";
  await addPoints(customerId, "b");
  await db.execute({ sql: "INSERT INTO branches(id,organization_id,code,name) VALUES (?, 'demo-rosinelda', 'T01', 'Local de prueba')", args: [tempBranch] });
  const requestC = (await request(customerContext, "/api/cuenta/recompensas", 200, {
    action: "request", rewardId: "demo-recompensa-helado", branchId: tempBranch, key: randomUUID(),
  })).request;
  const insufficient = await adminContext.request.post("/api/caja/recompensas", {
    data: { action: "confirm", code: requestC.code, key: randomUUID() },
  });
  assert.equal(insufficient.status(), 409);
  assert.match((await insufficient.json()).error, /Stock insuficiente/);
  const [stillPending] = await query("SELECT status FROM loyalty_redemption_requests WHERE id=?", [requestC.id]);
  assert.equal(stillPending.status, "pending");
  const [noRedemption] = await query("SELECT COUNT(*) AS count FROM loyalty_redemptions WHERE request_id=?", [requestC.id]);
  assert.equal(noRedemption.count, 0);
  const [noMovements] = await query("SELECT COUNT(*) AS count FROM stock_movements WHERE branch_id=? AND reason='loyalty_redemption'", [tempBranch]);
  assert.equal(noMovements.count, 0);

  stage = "aislamiento entre clientes";
  const otherContext = await browser.newContext({ baseURL: base.origin });
  await request(otherContext, "/api/cuenta", 200, { action: "login", email: demoEmail, password: demoPassword });
  const otherRequests = await request(otherContext, "/api/cuenta/recompensas", 200);
  assert.equal(otherRequests.requests.some((item) => item.id === requestB.id), false);
  await request(otherContext, "/api/cuenta/recompensas", 404, { action: "cancel", requestId: requestB.id, key: randomUUID() });
  await otherContext.close();

  await adminContext.close();
  await cashierContext.close();
  await customerContext.close();
  console.log("Turso Cloud: solicitud, cancelación, aislamiento de sucursal, canje por cajero, idempotencia, doble canje, inventario, sellos, auditoría, stock insuficiente y rollback verificados.");
} catch (error) {
  console.error("La prueba falló en " + stage + ".");
  if (error instanceof Error) console.error(error.message.replaceAll(testPassword, "[oculto]").replaceAll(demoPassword, "[oculto]").split("\n").slice(0, 7).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("No se pudo limpiar la prueba de canje: " + (error instanceof Error ? error.message : String(error)));
  }
  await browser?.close();
  db.close();
}
