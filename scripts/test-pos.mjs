import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

assert(process.argv.includes("--demo"), "La prueba escribe ventas ficticias. Usa una base de demostración y añade --demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");
const code = process.env.POS_ADMIN_CODE;
assert(code?.length >= 16, "Configura POS_ADMIN_CODE para ejecutar la prueba.");
const db = openDatabase();
assert(db, "Configura las variables privadas de Turso Cloud.");
const screenshots = process.env.POS_SCREENSHOTS_DIR;
const apiPath = "/api/caja";
const reason = "Prueba de integración de caja";
const orderKeys = new Set();
let browser;
let request;
let stage = "preparación";

const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
const stock = async () => Object.fromEntries((await query(`SELECT ingredient_id,available_quantity
  FROM branch_inventory_balances WHERE branch_id='demo-local-1'
    AND ingredient_id IN ('demo-vaso','demo-vainilla','demo-salsa') ORDER BY ingredient_id`))
  .map((row) => [row.ingredient_id, row.available_quantity]));
const findSale = async (key) => (await query(`SELECT o.status,o.total_cents,i.id AS invoice_id,
  pd.method,pd.outcome,pd.change_cents,pd.transfer_reference
  FROM orders o JOIN pos_payment_details pd ON pd.order_id=o.id LEFT JOIN invoices i ON i.order_id=o.id
  WHERE o.checkout_key=?`, [key]))[0];

async function send(data, expected = 200) {
  if (data.action === "checkout") orderKeys.add(data.key);
  const response = await request.post(apiPath, { data });
  assert.equal(response.status(), expected, "HTTP inesperado para " + data.action);
  return response.json();
}

async function voidSale(invoiceId) {
  const data = { action: "void", invoiceId, key: randomUUID(), reason };
  await send(data);
  await send(data);
  const [voids] = await query("SELECT COUNT(*) AS count FROM invoice_voids WHERE invoice_id=?", [invoiceId]);
  assert.equal(voids.count, 1);
}

async function screen(page, file) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, file), fullPage: true });
}

try {
  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const context = await browser.newContext({ baseURL: base.origin, viewport: { width: 1440, height: 1080 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  request = context.request;
  stage = "protección de la caja";
  assert.equal((await request.get(apiPath)).status(), 401);
  await page.goto("/caja");
  await page.getByLabel("Código de caja").fill(code);
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByRole("heading", { name: "Productos", exact: true }).waitFor();

  const initialStock = await stock();
  assert(initialStock["demo-vaso"] >= 2 && initialStock["demo-vainilla"] >= 160, "La demo necesita existencias suficientes.");
  const [product] = await query("SELECT price_cents FROM products WHERE id='demo-copa-rosinelda' AND is_demo=1 AND active=1");
  const view = await (await request.get(apiPath)).json();
  assert(Array.isArray(view.categories) && view.categories.length >= 1, "La caja debe exponer categorías.");
  assert(view.products.every((item) => item.categoryId && item.categoryName), "Cada producto debe incluir su categoría.");
  const demoProduct = view.products.find((item) => item.id === "demo-copa-rosinelda");
  assert(demoProduct, "La demo debe ofrecer la Copa Rosinelda.");
  await page.getByLabel("Buscar producto").fill("Copa Rosinelda");
  await page.getByLabel("Categoría").selectOption(demoProduct.categoryId);
  assert.equal(await page.getByRole("button", { name: "Agregar Copa Rosinelda", exact: true }).count(), 1);
  await page.getByLabel("Buscar producto").fill("producto inexistente");
  await page.getByText("No hay productos que coincidan con la búsqueda.").waitFor();
  await page.getByLabel("Buscar producto").fill("");
  assert.equal(await page.getByRole("button", { name: "Agregar Copa Rosinelda", exact: true }).count(), 1);
  const gross = (count, discount = 0) => {
    const basePrice = product.price_cents * count - discount;
    return basePrice + Math.floor((basePrice * view.taxBps + 5000) / 10000);
  };
  const fixture = (payment, quantity = 1) => ({
    action: "checkout", key: randomUUID(), lines: [{ id: "demo-copa-rosinelda", quantity }],
    discount: 0, expectedTotal: gross(quantity), customer: "final", payment,
  });
  const add = () => page.getByRole("button", { name: "Agregar Copa Rosinelda", exact: true }).click();
  const submit = async () => {
    const completed = page.waitForResponse((response) => response.url().endsWith(apiPath)
      && response.request().method() === "POST" && response.request().postDataJSON()?.action === "checkout");
    await page.getByRole("button", { name: "Cobrar venta" }).click();
    const response = await completed;
    const posted = response.request().postDataJSON();
    orderKeys.add(posted.key);
    return { key: posted.key, status: response.status(), body: await response.json() };
  };

  stage = "cobro en efectivo, descuento y vuelto desde la interfaz";
  await add();
  await page.getByLabel("Cliente", { exact: true }).selectOption("demo");
  await page.getByLabel("Descuento en USD").fill("0.50");
  await page.getByLabel("Efectivo recibido en USD").fill("10");
  await screen(page, "fase3-caja.png");
  const sale = await submit();
  assert.equal(sale.status, 200);
  assert.equal(sale.body.status, "approved");
  const saved = await findSale(sale.key);
  assert.equal(saved.invoice_id, sale.body.invoiceId);
  assert.equal(saved.total_cents, gross(1, 50));
  assert.equal(saved.change_cents, 1000 - gross(1, 50));
  assert.equal(saved.method, "cash");
  assert.equal((await stock())["demo-vaso"], initialStock["demo-vaso"] - 1);
  assert.equal((await stock())["demo-vainilla"], initialStock["demo-vainilla"] - 80);

  stage = "consulta e impresión de la factura desde la interfaz";
  await page.getByRole("link", { name: "Ver factura", exact: true }).click();
  const invoiceHeading = page.getByRole("heading", { name: /Factura interna DEMO-/ });
  await invoiceHeading.waitFor();
  const invoiceLabel = (await invoiceHeading.textContent()).replace("Factura interna ", "");
  await page.getByText("DEMO-CLIENTE", { exact: true }).waitFor();
  await screen(page, "fase3-factura.png");
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.getByRole("button", { name: "Imprimir" }).isVisible(), false);
  assert.equal(await invoiceHeading.isVisible(), true);
  await page.emulateMedia({ media: "screen" });

  stage = "anulación y reposición desde la interfaz";
  await page.getByLabel("Motivo de anulación").fill(reason);
  await page.getByRole("button", { name: "Confirmar anulación" }).click();
  await page.getByText("Factura anulada", { exact: true }).waitFor();
  assert.equal((await findSale(sale.key)).status, "void");
  assert.deepEqual(await stock(), initialStock);
  const [loyalty] = await query(`SELECT SUM(l.points_delta) AS points,COUNT(*) AS entries FROM loyalty_entries l
    JOIN orders o ON o.id=l.order_id WHERE o.checkout_key=?`, [sale.key]);
  assert.deepEqual({ ...loyalty }, { points: 0, entries: 2 });

  stage = "búsqueda de factura por número";
  await page.getByRole("link", { name: "Historial de facturas" }).click();
  await page.getByLabel("Número de factura").fill(invoiceLabel);
  await page.getByRole("region", { name: "Historial de facturas" }).getByRole("button", { name: "Buscar" }).click();
  await invoiceHeading.waitFor();
  await page.getByRole("link", { name: "Volver a caja" }).click();
  await page.getByRole("heading", { name: "Productos", exact: true }).waitFor();

  stage = "tarjeta rechazada desde la interfaz";
  await add();
  await page.getByLabel("Forma de pago").selectOption("card");
  await page.getByLabel("Resultado de prueba").selectOption("decline");
  const denied = await submit();
  await page.getByText("Pago rechazado.", { exact: false }).waitFor();
  const rejected = await findSale(denied.key);
  assert.equal(rejected.outcome, "declined");
  assert.equal(rejected.status, "pending");
  assert.equal(rejected.invoice_id, null);
  assert.deepEqual(await stock(), initialStock);

  stage = "tarjeta aprobada e inventario insuficiente desde la interfaz";
  await page.getByLabel("Resultado de prueba").selectOption("approve");
  await page.getByRole("spinbutton", { name: "Cantidad de Copa Rosinelda" }).fill("99");
  const blocked = await submit();
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /Stock insuficiente/);
  assert.equal(await findSale(blocked.key), undefined);
  assert.deepEqual(await stock(), initialStock);
  await page.getByRole("spinbutton", { name: "Cantidad de Copa Rosinelda" }).fill("1");
  const card = await submit();
  assert.equal(card.body.status, "approved");
  await voidSale(card.body.invoiceId);

  stage = "transferencia desde la interfaz";
  await add();
  await page.getByLabel("Forma de pago").selectOption("transfer");
  const uiReference = "REF-UI-" + randomUUID().slice(0, 12);
  await page.getByLabel("Referencia de transferencia").fill(uiReference);
  const transfer = await submit();
  assert.equal(transfer.body.status, "approved");
  const savedTransfer = await findSale(transfer.key);
  assert.equal(savedTransfer.transfer_reference, uiReference.toUpperCase());
  assert.equal(savedTransfer.method, "transfer");

  const cashierCode = process.env.POS_CASHIER_CODE;
  if (cashierCode) {
    stage = "restricción de anulaciones para el rol cajero";
    const cashier = await browser.newContext({ baseURL: base.origin });
    try {
      const auth = await cashier.request.post(apiPath, { data: { action: "login", code: cashierCode } });
      assert.equal(auth.status(), 200);
      const cashierInvoice = await cashier.request.get(apiPath + "?factura=" + transfer.body.invoiceId);
      assert.equal(cashierInvoice.status(), 200);
      const forbidden = await cashier.request.post(apiPath, { data: {
        action: "void", invoiceId: transfer.body.invoiceId, key: randomUUID(), reason,
      } });
      assert.equal(forbidden.status(), 403);
      assert.equal((await findSale(transfer.key)).status, "paid");
    } finally { await cashier.close(); }
  }
  await voidSale(transfer.body.invoiceId);

  stage = "transferencia simulada, concurrencia e idempotencia";
  const payment = { method: "transfer", reference: "REF-" + randomUUID().slice(0, 12) };
  const payload = fixture(payment);
  const [first, second] = await Promise.all([send(payload), send(payload)]);
  assert.equal(first.status, "approved");
  assert.deepEqual(first, second);
  assert.equal((await findSale(payload.key)).method, "transfer");
  assert.equal((await findSale(payload.key)).transfer_reference, payment.reference.toUpperCase());
  assert.equal((await stock())["demo-vaso"], initialStock["demo-vaso"] - 1);
  const [once] = await query(`SELECT COUNT(*) AS orders,COUNT(i.id) AS invoices,COUNT(pd.attempt_id) AS attempts
    FROM orders o JOIN pos_payment_details pd ON pd.order_id=o.id JOIN invoices i ON i.order_id=o.id WHERE o.checkout_key=?`, [payload.key]);
  assert.deepEqual({ ...once }, { orders: 1, invoices: 1, attempts: 1 });
  assert.equal((await send(fixture(payment))).status, "declined");
  await voidSale(first.invoiceId);
  assert.deepEqual(await stock(), initialStock);

  stage = "dos ventas en competencia por el último stock suficiente";
  const maxUnits = Math.min(initialStock["demo-vaso"], Math.floor(initialStock["demo-vainilla"] / 80), Math.floor(initialStock["demo-salsa"] / 12));
  const count = Math.floor(maxUnits / 2) + 1;
  assert(count <= 99 && count <= maxUnits);
  const contenders = [fixture({ method: "card", scenario: "approve" }, count), fixture({ method: "card", scenario: "approve" }, count)];
  const results = await Promise.all(contenders.map(async (data) => {
    orderKeys.add(data.key);
    const response = await request.post(apiPath, { data });
    return { status: response.status(), body: await response.json() };
  }));
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const winner = results.find((result) => result.status === 200).body;
  const loser = results.find((result) => result.status === 409).body;
  assert.equal(winner.status, "approved");
  assert.match(loser.error, /Stock insuficiente/);
  await voidSale(winner.invoiceId);
  assert.deepEqual(await stock(), initialStock);

  stage = "caja táctil a 390 px";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("heading", { name: "Productos", exact: true }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(page, "fase3-caja-movil.png");
  console.log("Turso Cloud: efectivo y vuelto, tarjeta aprobada y rechazada, transferencia, factura e impresión, anulación, inventario y concurrencia verificados.");
} catch (error) {
  console.error("La prueba falló en " + stage + ".");
  if (error instanceof Error) console.error(error.message.replaceAll(code, "[oculto]").replaceAll(process.env.POS_CASHIER_CODE || code, "[oculto]").split("\n").slice(0, 5).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    for (const key of orderKeys) {
      const sale = await findSale(key);
      if (sale?.status === "paid" && sale.invoice_id && request) await voidSale(sale.invoice_id);
    }
  } finally {
    await browser?.close();
    db.close();
  }
}
