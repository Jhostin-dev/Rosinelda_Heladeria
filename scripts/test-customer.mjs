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

assert(process.argv.includes("--demo"), "La prueba escribe cuentas y ventas ficticias. Usa una base de demostración y añade --demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");
const adminCode = process.env.POS_ADMIN_CODE;
const cashierCode = process.env.POS_CASHIER_CODE;
assert(adminCode?.length >= 16, "Configura POS_ADMIN_CODE para ejecutar la prueba.");
assert(cashierCode?.length >= 16, "Configura POS_CASHIER_CODE para ejecutar la prueba.");
const db = openDatabase();
assert(db, "Configura las variables privadas de Turso Cloud.");

const testEmail = "cliente.prueba@demo.rosinelda";
const testPassword = "Rosinelda2026!";
const testName = "Cliente de Prueba";
const demoEmail = "cliente@demo.rosinelda";
const demoPassword = "Rosinelda2026!";
const screenshots = process.env.CUSTOMER_SCREENSHOTS_DIR;

const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
const stock = async () => Object.fromEntries((await query(`SELECT ingredient_id,available_quantity
  FROM inventory_balances WHERE ingredient_id IN ('demo-vaso','demo-vainilla') ORDER BY ingredient_id`))
  .map((row) => [row.ingredient_id, row.available_quantity]));

function placeholders(count) {
  return new Array(count).fill("?").join(",");
}

async function cleanup() {
  const [customer] = await query(`SELECT c.id FROM customers c
    JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  const emailHash = createHash("sha256").update("rosinelda-customer-login:" + testEmail.toLowerCase()).digest("hex");
  await db.execute("DELETE FROM staff_login_attempts");
  if (!customer) {
    await db.execute({ sql: "DELETE FROM customer_login_attempts WHERE email_hash=?", args: [emailHash] });
    await db.execute({ sql: "DELETE FROM customer_registration_attempts WHERE email_hash=?", args: [emailHash] });
    return;
  }

  const customerId = String(customer.id);
  const orders = await query("SELECT id FROM orders WHERE customer_id=?", [customerId]);
  const orderIds = orders.map((order) => String(order.id));
  const tx = await db.transaction("write");
  try {
    if (orderIds.length) {
      const slots = placeholders(orderIds.length);
      const invoices = await tx.execute({
        sql: `SELECT i.id AS invoice_id FROM invoices i WHERE i.order_id IN (${slots})`,
        args: orderIds,
      });
      const invoiceIds = invoices.rows.map((row) => String(row.invoice_id));
      const movements = await tx.execute({
        sql: `SELECT movement_id FROM order_stock_movements WHERE order_id IN (${slots})`,
        args: orderIds,
      });
      const movementIds = movements.rows.map((row) => String(row.movement_id));
      if (invoiceIds.length) {
        await tx.execute({ sql: `DELETE FROM invoice_voids WHERE invoice_id IN (${placeholders(invoiceIds.length)})`, args: invoiceIds });
      }
      await tx.execute({ sql: `DELETE FROM invoices WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM pos_checkout_requests WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM pos_payment_details WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM payments WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM payment_attempts WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM order_promotions WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM order_audit_events WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM order_item_recipes WHERE order_id IN (${slots})`, args: orderIds });
      await tx.execute({ sql: `DELETE FROM order_stock_movements WHERE order_id IN (${slots})`, args: orderIds });
      if (movementIds.length) {
        await tx.execute({ sql: `DELETE FROM stock_movements WHERE id IN (${placeholders(movementIds.length)})`, args: movementIds });
      }
      await tx.execute({ sql: `DELETE FROM order_items WHERE order_id IN (${slots})`, args: orderIds });
    }
    await tx.execute({ sql: "DELETE FROM loyalty_entries WHERE customer_id=? AND kind='reverse'", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM loyalty_entries WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM orders WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM customer_sessions WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM customer_accounts WHERE customer_id=?", args: [customerId] });
    await tx.execute({ sql: "DELETE FROM customers WHERE id=?", args: [customerId] });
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

let browser;
let stage = "preparación";
try {
  stage = "limpieza inicial";
  await cleanup();

  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const customerContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  const page = await customerContext.newPage();
  page.setDefaultTimeout(10000);

  stage = "protección de la cuenta";
  const anonymous = await customerContext.request.get("/api/cuenta");
  assert.equal(anonymous.status(), 200);
  assert.deepEqual(await anonymous.json(), { customer: null });
  const protectedPage = await page.goto("/mi-cuenta");
  assert.equal(protectedPage.status(), 200);
  assert(page.url().endsWith("/iniciar-sesion"));

  stage = "registro del cliente";
  await page.goto("/registro");
  await page.getByLabel("Nombre completo").fill(testName);
  await page.getByLabel("Correo electrónico").fill(testEmail);
  if (await page.getByLabel("Cédula ecuatoriana").count()) await page.getByLabel("Cédula ecuatoriana").fill(syntheticNumber);
  await page.getByLabel("Contraseña", { exact: true }).fill(testPassword);
  await page.getByLabel("Confirmar contraseña").fill(testPassword);
  await Promise.all([
    page.waitForURL("**/mi-cuenta"),
    page.getByRole("button", { name: "Crear mi cuenta" }).click(),
  ]);
  await page.getByRole("heading", { name: "Mi cuenta" }).waitFor();
  const membershipCode = (await page.locator(".account-member-code strong").textContent())?.trim();
  assert.match(membershipCode ?? "", /^ROS-[A-Z0-9]{6}$/);
  await page.getByText(testName, { exact: true }).waitFor();
  await page.locator(".desktop-login").getByText("Mi cuenta").waitFor();

  stage = "cierre de sesión y protección de rutas";
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL(base.origin + "/");
  const afterLogout = await page.goto("/mi-cuenta");
  assert(afterLogout.url().endsWith("/iniciar-sesion"));
  assert.deepEqual(await (await customerContext.request.get("/api/cuenta")).json(), { customer: null });

  stage = "protección contra cuentas duplicadas";
  await page.goto("/registro");
  await page.getByLabel("Nombre completo").fill("Otra cuenta");
  await page.getByLabel("Correo electrónico").fill(testEmail.toUpperCase());
  await page.getByLabel("Cédula ecuatoriana").fill(syntheticNumber);
  await page.getByLabel("Contraseña", { exact: true }).fill(testPassword);
  await page.getByLabel("Confirmar contraseña").fill(testPassword);
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  const duplicateError = page.locator(".customer-form-error");
  await duplicateError.waitFor();
  assert.match(await duplicateError.textContent() ?? "", /No se pudo registrar la cuenta/);

  stage = "inicio de sesión y rechazo de contraseña incorrecta";
  await page.goto("/iniciar-sesion");
  await page.getByLabel("Correo electrónico").fill(testEmail);
  if (await page.getByLabel("Cédula ecuatoriana").count()) await page.getByLabel("Cédula ecuatoriana").fill(syntheticNumber);
  await page.getByLabel("Contraseña", { exact: true }).fill("Incorrecta2026");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  const loginError = page.locator(".customer-form-error");
  await loginError.waitFor();
  assert.match(await loginError.textContent() ?? "", /incorrectos/);
  await page.getByLabel("Contraseña", { exact: true }).fill(testPassword);
  await Promise.all([
    page.waitForURL("**/mi-cuenta"),
    page.getByRole("button", { name: "Iniciar sesión" }).click(),
  ]);
  await page.getByRole("heading", { name: "Mi cuenta" }).waitFor();

  stage = "consulta del cliente en caja y venta asociada al código";
  const posContext = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  const pos = posContext.request;
  assert.equal((await pos.post("/api/caja", { data: { action: "login", code: cashierCode } })).status(), 200);
  const lookup = await pos.get("/api/caja?cliente=" + encodeURIComponent(membershipCode));
  assert.equal(lookup.status(), 200);
  const member = (await lookup.json()).member;
  assert.equal(member.accountCode, membershipCode);
  assert.equal(member.points, 0);

  const posPage = await posContext.newPage();
  posPage.setDefaultTimeout(10000);
  await posPage.goto("/caja");
  await posPage.getByRole("heading", { name: "Productos", exact: true }).waitFor();
  const initialStock = await stock();
  assert(initialStock["demo-vaso"] >= 1 && initialStock["demo-vainilla"] >= 80);
  await posPage.getByRole("button", { name: "Agregar Copa Rosinelda", exact: true }).click();
  await posPage.getByLabel("Cliente", { exact: true }).selectOption("member");
  await posPage.getByLabel("Buscar por").selectOption("identity");
  await posPage.getByLabel("Cédula", { exact: true }).fill(syntheticNumber);
  await posPage.getByRole("button", { name: "Consultar" }).click();
  await posPage.locator(".pos-member-info").getByText(testName, { exact: true }).waitFor();
  await posPage.getByRole("checkbox", { name: "Confirmé la membresía con el cliente" }).check();
  await posPage.getByLabel("Efectivo recibido en USD").fill("10");
  const completed = posPage.waitForResponse((response) => response.url().endsWith("/api/caja")
    && response.request().method() === "POST" && response.request().postDataJSON()?.action === "checkout");
  await posPage.getByRole("button", { name: "Cobrar venta" }).click();
  const saleResponse = await completed;
  const posted = saleResponse.request().postDataJSON();
  const sale = await saleResponse.json();
  assert.equal(saleResponse.status(), 200);
  assert.equal(sale.status, "approved");
  assert.equal(posted.customer, "member");
  assert.equal(posted.customerCode, membershipCode);

  const [saved] = await query(`SELECT o.id,o.customer_id,o.status,i.id AS invoice_id,i.series_code,i.number
    FROM orders o LEFT JOIN invoices i ON i.order_id=o.id WHERE o.checkout_key=?`, [posted.key]);
  assert.equal(saved.status, "paid");
  const [savedCustomer] = await query(`SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, [testEmail]);
  assert.equal(saved.customer_id, savedCustomer.id);
  const invoiceLabel = saved.series_code + "-" + String(saved.number).padStart(6, "0");
  const [loyalty] = await query(`SELECT COUNT(*) AS entries,COALESCE(SUM(points_delta),0) AS points
    FROM loyalty_entries WHERE order_id=? AND customer_id=?`, [saved.id, savedCustomer.id]);
  assert.deepEqual({ ...loyalty }, { entries: 1, points: 1 });
  const afterSaleStock = await stock();
  assert.equal(afterSaleStock["demo-vaso"], initialStock["demo-vaso"] - 1);
  assert.equal(afterSaleStock["demo-vainilla"], initialStock["demo-vainilla"] - 80);

  stage = "historial, detalle y tarjeta del cliente";
  await page.goto("/mi-cuenta");
  await page.getByText("1 de 10", { exact: true }).waitFor();
  await page.getByText(invoiceLabel, { exact: true }).waitFor();
  await page.locator(".desktop-login").getByText("Mi cuenta").waitFor();
  await screen(page, "clientes-escritorio.webp");
  await page.goto("/mis-pedidos");
  await page.getByText(invoiceLabel, { exact: true }).waitFor();
  await page.getByText("Pagada", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Ver detalle" }).first().click();
  await page.waitForURL("**/mis-pedidos/" + saved.id);
  await page.getByRole("heading", { name: invoiceLabel }).waitFor();
  await page.getByText("Copa Rosinelda", { exact: true }).waitFor();
  await page.getByText("Pago simulado", { exact: true }).waitFor();
  await page.getByText("+1 sello", { exact: true }).waitFor();
  await page.goto("/mis-recompensas");
  await page.getByText("1 de 10 sellos", { exact: true }).waitFor();
  await page.getByText("Compra válida", { exact: true }).waitFor();
  await page.getByText("+1", { exact: true }).waitFor();

  stage = "diseño móvil de la cuenta";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mi-cuenta");
  await page.getByRole("heading", { name: "Mi cuenta" }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(page, "clientes-movil.webp");
  await page.setViewportSize({ width: 1440, height: 1080 });

  stage = "aislamiento entre clientes";
  const otherContext = await browser.newContext({ baseURL: base.origin });
  const otherLogin = await otherContext.request.post("/api/cuenta", { data: { action: "login", email: demoEmail, password: demoPassword } });
  assert.equal(otherLogin.status(), 200, "La cuenta de demostración debe existir. Ejecuta db:seed --demo.");
  const otherPage = await otherContext.newPage();
  const forbidden = await otherPage.goto("/mis-pedidos/" + saved.id);
  assert.equal(forbidden.status(), 404);
  await otherContext.close();

  stage = "anulación y reversión de sellos";
  const adminContext = await browser.newContext({ baseURL: base.origin });
  const adminApi = adminContext.request;
  assert.equal((await adminApi.post("/api/caja", { data: { action: "login", code: adminCode } })).status(), 200);
  const voidData = { action: "void", invoiceId: saved.invoice_id, key: randomUUID(), reason: "Prueba de anulación del Club Rosinelda" };
  assert.equal((await adminApi.post("/api/caja", { data: voidData })).status(), 200);
  assert.equal((await adminApi.post("/api/caja", { data: voidData })).status(), 200);
  const [voided] = await query("SELECT status FROM orders WHERE id=?", [saved.id]);
  assert.equal(voided.status, "void");
  assert.deepEqual(await stock(), initialStock);
  const [reversed] = await query(`SELECT COUNT(*) AS entries,COALESCE(SUM(points_delta),0) AS points
    FROM loyalty_entries WHERE order_id=? AND customer_id=?`, [saved.id, savedCustomer.id]);
  assert.deepEqual({ ...reversed }, { entries: 2, points: 0 });
  await page.goto("/mis-pedidos");
  await page.getByText("Anulada", { exact: true }).waitFor();
  await page.goto("/mis-recompensas");
  await page.getByText("0 de 10 sellos", { exact: true }).waitFor();
  await page.getByText("Ajuste por anulación", { exact: true }).waitFor();
  await page.goto("/mis-pedidos/" + saved.id);
  await page.getByText("Esta compra fue anulada", { exact: false }).waitFor();

  await adminContext.close();
  await posContext.close();
  await customerContext.close();
  console.log("Turso Cloud: registro, sesión, código de membresía, venta por cajero, factura, inventario, sello, historial, recompensas, anulación por administración, aislamiento y diseño móvil verificados.");
} catch (error) {
  console.error("La prueba falló en " + stage + ".");
  if (error instanceof Error) console.error(error.message.replaceAll(testPassword, "[oculto]").replaceAll(demoPassword, "[oculto]").split("\n").slice(0, 8).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("No se pudo limpiar la cuenta de prueba: " + (error instanceof Error ? error.message : String(error)));
  }
  await browser?.close();
  db.close();
}
