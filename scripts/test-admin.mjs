import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

assert(process.argv.includes("--demo"), "Usa --demo con la base aislada de administración.");
const databaseHost = new URL(process.env.TURSO_DATABASE_URL ?? "").hostname;
assert(databaseHost.startsWith("rosinelda-admin-demo-") || databaseHost.startsWith("rosinelda-ops-demo-"),
  "Esta prueba escribe fixtures y solo admite una base aislada rosinelda-admin-demo o rosinelda-ops-demo.");
const baseURL = process.argv.find((value) => /^https?:/.test(value)) ?? "http://127.0.0.1:3945";
const screenshots = process.env.ADMIN_SCREENSHOTS_DIR;
const db = openDatabase();
const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });
const suffix = randomUUID().slice(0, 8);
const ingredient = "admin-item-" + suffix;
const ingredientName = "Insumo ficticio " + suffix;
const productName = "Copa de prueba " + suffix;
const branch = "demo-local-1";
const foreignBranch = "foreign-admin-" + suffix;
const inventoryApi = "/api/admin/inventario";
const productApi = "/api/admin/productos";
const query = async (sql, args = []) => (await db.execute({ sql, args })).rows;
let stage = "preparación";

async function save(page, endpoint, label) {
  const completed = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
    && response.request().method() === "POST");
  await page.getByRole("button", { name: label, exact: true }).click();
  const response = await completed;
  const body = await response.json();
  assert.equal(response.status(), 200, body.error);
  return body;
}

async function stock() {
  const [row] = await query("SELECT available_quantity FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id=?", [branch, ingredient]);
  return row.available_quantity;
}

async function stockAt(branchId) {
  const [row] = await query("SELECT available_quantity FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id=?", [branchId, ingredient]);
  return Number(row?.available_quantity ?? 0);
}

try {
  await db.batch([
    { sql: "INSERT INTO ingredients(id,name,unit) VALUES(?,?,'g')", args: [ingredient, ingredientName] },
    { sql: "INSERT INTO organizations(id,name) VALUES(?,?)", args: [foreignBranch, "Organización ficticia " + suffix] },
    { sql: "INSERT INTO branches(id,organization_id,code,name) VALUES(?,?,'T01',?)", args: [foreignBranch, foreignBranch, "Otro local ficticio " + suffix] },
  ], "write");
  const admin = await browser.newContext({ baseURL });
  const guest = await browser.newContext({ baseURL });
  const cashier = await browser.newContext({ baseURL });
  const page = await admin.newPage();
  await page.goto("/caja");
  await page.getByLabel("Código de caja").fill(process.env.POS_ADMIN_CODE);
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByRole("link", { name: "Administración", exact: true }).waitFor();
  assert.equal((await cashier.request.post("/api/caja", { data: { action: "login", code: process.env.POS_CASHIER_CODE } })).status(), 200);

  stage = "crear producto desde administración";
  await page.goto("/admin/productos");
  const productForm = page.getByRole("region", { name: "Crear producto" });
  await productForm.getByLabel("Nombre", { exact: true }).fill(productName);
  await productForm.getByLabel("Descripción").fill("Producto ficticio para validar administración.");
  await productForm.getByLabel("Categoría").selectOption("copas");
  await page.getByLabel("Precio en centavos").fill("450");
  await page.getByLabel("Activo", { exact: true }).check();
  await page.getByLabel("Comprable", { exact: true }).check();
  await page.getByLabel("Foto incluida").selectOption("/images/catalog/copa-rosinelda.webp");
  await page.getByLabel("Texto alternativo para la foto nueva").fill("Foto ilustrativa para el producto de prueba");
  await page.getByLabel(ingredientName + " (g)", { exact: true }).fill("3");
  const { id } = await save(page, productApi, "Guardar producto");
  await page.waitForURL("**/admin/productos?id=" + id);
  assert.equal((await query("SELECT price_cents,purchasable FROM products WHERE id=?", [id]))[0].price_cents, 450);
  assert.equal((await query("SELECT quantity FROM recipe_items JOIN recipes ON id=recipe_id WHERE product_id=?", [id]))[0].quantity, 3);

  stage = "categorías del catálogo";
  const categoryName = "Categoría ficticia " + suffix;
  const createdCategory = await admin.request.post("/api/admin/categorias", { form: { action: "create", name: categoryName } });
  assert.equal(createdCategory.status(), 200, await createdCategory.text());
  const category = await createdCategory.json();
  assert.equal((await admin.request.post("/api/admin/categorias", { form: { action: "create", name: categoryName.toUpperCase() } })).status(), 409);
  assert.equal((await cashier.request.post("/api/admin/categorias", { form: { action: "create", name: categoryName + " cajero" } })).status(), 403);
  assert.equal((await admin.request.post("/api/admin/categorias", { form: { action: "toggle", id: category.id, active: "0" } })).status(), 200);
  assert.equal((await query("SELECT active FROM categories WHERE id=?", [category.id]))[0].active, 0);
  assert.equal((await admin.request.post("/api/admin/categorias", { form: { action: "toggle", id: category.id, active: "1" } })).status(), 200);

  const invalidProduct = { id, revision: "0", name: productName, description: "Producto ficticio para validación.",
    category: "copas", active: "on", purchasable: "on", ["ingredient:" + ingredient]: "3" };
  assert.equal((await admin.request.post(productApi, { form: { ...invalidProduct, price: "-100" } })).status(), 400);
  assert.equal((await admin.request.post(productApi, { form: { ...invalidProduct, price: "0" } })).status(), 400);
  assert.equal((await admin.request.post(productApi, { form: { ...invalidProduct, price: "450",
    photoPath: "/images/catalog/ausente.webp", photoAlt: "Foto ficticia" } })).status(), 400);

  stage = "autorización y entradas de mercadería";
  const entry = { action: "receive", branch, ingredient, unit: "g", amount: "3", reason: "Recepción duplicada " + suffix, key: randomUUID() };
  assert.equal((await guest.request.post(inventoryApi, { form: entry })).status(), 401);
  assert.equal((await cashier.request.post(inventoryApi, { form: entry })).status(), 403);
  assert.equal((await cashier.request.post(productApi, { form: { id, name: "Edición de cajero" } })).status(), 403);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...entry, branch: foreignBranch } })).status(), 403);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...entry, amount: "0" } })).status(), 400);
  const duplicated = await Promise.all([admin.request.post(inventoryApi, { form: entry }), admin.request.post(inventoryApi, { form: entry })]);
  for (const result of duplicated) assert.equal(result.status(), 200, await result.text());
  assert.equal(await stock(), 3);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...entry, amount: "8" } })).status(), 409);

  await page.goto("/admin/inventario?branchId=" + branch);
  const receiving = page.getByRole("region", { name: "Entrada de mercadería" });
  await receiving.getByLabel("Ingrediente").selectOption(ingredient);
  await receiving.getByLabel("Cantidad recibida").fill("9");
  await receiving.getByLabel("Motivo o referencia").fill("Entrada UI de prueba " + suffix);
  await save(page, inventoryApi, "Registrar entrada");
  assert.equal(await stock(), 12);
  const minimum = page.getByRole("region", { name: "Configurar mínimos" });
  await minimum.getByLabel("Ingrediente").selectOption(ingredient);
  await minimum.getByLabel("Stock mínimo").fill("10");
  await save(page, inventoryApi, "Guardar mínimo");
  assert.equal((await query("SELECT threshold FROM branch_inventory_status WHERE branch_id=? AND ingredient_id=?", [branch, ingredient]))[0].threshold, 10);

  stage = "cambio de precio y transacciones";
  const cart = await guest.request.post("/api/carrito", { data: { action: "add-product", productId: id, quantity: 1 } });
  assert.equal(cart.status(), 200);
  const priorTotal = (await cart.json()).total;
  await page.goto("/admin/productos?id=" + id);
  await page.getByLabel("Precio en centavos").fill("575");
  await save(page, productApi, "Guardar producto");
  const publicPage = await guest.newPage();
  await publicPage.goto("/catalogo/" + id);
  await publicPage.getByRole("heading", { name: productName }).waitFor();
  assert.match(await publicPage.locator("main").innerText(), /5,75/);
  const view = await (await admin.request.get("/api/caja?branchId=" + branch)).json();
  assert.equal(view.products.find((item) => item.id === id)?.price, 575);
  const calculate = (number) => Math.round(575 * number * (10000 + view.taxBps) / 10000);
  const payload = { action: "checkout", branchId: branch, lines: [{ id, quantity: 1 }], discount: 0, customer: "final", payment: { method: "cash", tendered: 10000 } };
  assert.equal((await admin.request.post("/api/caja", { data: { ...payload, key: randomUUID(), expectedTotal: 1 } })).status(), 409);
  assert.equal((await admin.request.post("/api/caja", { data: {
    ...payload, key: randomUUID(), lines: [{ id, quantity: 5 }], expectedTotal: calculate(5),
  } })).status(), 409);
  const stale = await guest.request.post("/api/pedidos", { data: {
    key: randomUUID(), branchId: branch, guestName: "Persona ficticia", fulfillment: "pickup",
    paymentMethod: "cash", expectedTotal: priorTotal,
  } });
  assert.equal(stale.status(), 409, await stale.text());
  assert.equal(await stock(), 12);

  await page.goto("/caja");
  await page.getByRole("button", { name: "Agregar " + productName, exact: true }).click();
  await page.getByLabel("Efectivo recibido en USD").fill("10");
  const saleResponse = await save(page, "/api/caja", "Cobrar venta");
  assert.equal(saleResponse.status, "approved");
  assert.equal(await stock(), 9);
  const after = await (await admin.request.get("/api/caja?branchId=" + branch)).json();
  const [status] = await query("SELECT available_quantity, threshold FROM branch_inventory_status WHERE branch_id=? AND ingredient_id=?", [branch, ingredient]);
  assert.equal(status.available_quantity, 9);
  assert(status.available_quantity <= status.threshold);
  const lowStock = await query(`SELECT i.name,b.unit,b.available_quantity AS stock FROM branch_inventory_status b
    JOIN ingredients i ON i.id=b.ingredient_id
    WHERE b.branch_id=? AND b.available_quantity<=b.threshold
    ORDER BY b.available_quantity,i.name LIMIT 12`, [branch]);
  assert.deepEqual(after.dashboard.lowStock, lowStock.map(({ name, unit, stock }) => ({ name, unit, stock })));
  const invoice = await query("SELECT total_cents FROM invoices WHERE id=?", [saleResponse.invoiceId]);
  assert.equal(invoice[0].total_cents, calculate(1));
  await page.getByRole("link", { name: "Ver factura", exact: true }).click();
  await page.getByRole("heading", { name: /Factura interna/ }).waitFor();

  stage = "resumen administrativo";
  const dashboard = await admin.request.get("/api/admin/dashboard?period=today&branchId=" + branch);
  assert.equal(dashboard.status(), 200, await dashboard.text());
  const summary = await dashboard.json();
  assert.equal(summary.sales.byHour.length, 24);
  assert(summary.sales.period.count >= 1);
  assert(summary.sales.byCategory.some((category) => category.units >= 1));
  assert.equal(typeof summary.sales.previous.from, "string");
  assert.equal(typeof summary.orders.attention.open, "number");
  assert(Array.isArray(summary.products.unavailable));
  assert(Array.isArray(summary.expenses.byCategory));
  assert(summary.preparation.averageMinutes === null || Number.isInteger(summary.preparation.averageMinutes));
  assert.equal((await admin.request.get("/api/admin/dashboard?period=semester")).status(), 400);
  assert.equal((await cashier.request.get("/api/admin/dashboard")).status(), 403);
  assert.equal((await admin.request.get("/caja/cocina")).status(), 200);

  stage = "desactivación e historial";
  await page.goto("/admin/productos?id=" + id);
  await page.getByLabel("Activo", { exact: true }).uncheck();
  await save(page, productApi, "Guardar producto");
  const changes = await query("SELECT snapshot FROM admin_product_changes WHERE product_id=? ORDER BY revision", [id]);
  assert.deepEqual(changes.map((row) => JSON.parse(row.snapshot).price), [450, 575, 575]);
  assert.equal(JSON.parse(changes.at(-1).snapshot).active, false);
  assert.equal((await admin.request.post("/api/caja", { data: { ...payload, key: randomUUID(), expectedTotal: calculate(1) } })).status(), 409);
  assert.equal((await guest.request.get("/catalogo/" + id)).status(), 404);
  assert.equal((await query("SELECT COUNT(*) AS count FROM invoices WHERE id=?", [saleResponse.invoiceId]))[0].count, 1);

  stage = "mermas y transferencias auditadas";
  const waste = { action: "waste", branch, ingredient, unit: "g", amount: "2", reason: "Merma ficticia " + suffix, key: randomUUID() };
  assert.equal((await admin.request.post(inventoryApi, { form: waste })).status(), 200);
  assert.equal((await admin.request.post(inventoryApi, { form: waste })).status(), 200);
  assert.equal(await stock(), 7);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...waste, amount: "3" } })).status(), 409);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...waste, key: randomUUID(), amount: "999999" } })).status(), 409);
  const transfer = { action: "transfer", branch, toBranch: "demo-local-2", ingredient, unit: "g", amount: "3",
    reason: "Traslado ficticio " + suffix, key: randomUUID() };
  assert.equal((await admin.request.post(inventoryApi, { form: transfer })).status(), 200);
  assert.equal((await admin.request.post(inventoryApi, { form: transfer })).status(), 200);
  assert.equal(await stock(), 4);
  assert.equal(await stockAt("demo-local-2"), 3);
  assert.equal((await admin.request.post(inventoryApi, { form: { ...transfer, key: randomUUID(), toBranch: foreignBranch } })).status(), 403);
  assert.equal((await query("SELECT COUNT(*) AS count FROM inventory_writeoffs WHERE branch_id=? AND ingredient_id=?", [branch, ingredient]))[0].count, 1);
  assert.equal((await query("SELECT COUNT(*) AS count FROM inventory_transfers WHERE from_branch_id=? AND ingredient_id=?", [branch, ingredient]))[0].count, 1);
  const contenders = await Promise.all([
    admin.request.post(inventoryApi, { form: { ...transfer, amount: "4", key: randomUUID() } }),
    admin.request.post(inventoryApi, { form: { ...transfer, amount: "4", key: randomUUID() } }),
  ]);
  assert.deepEqual(contenders.map((response) => response.status()).sort(), [200, 409]);
  assert.equal(await stock(), 0);
  assert.equal(await stockAt("demo-local-2"), 7);
  assert.equal((await query("SELECT COUNT(*) AS count FROM inventory_transfers WHERE from_branch_id=? AND ingredient_id=?", [branch, ingredient]))[0].count, 2);

  stage = "adaptación móvil, tablet y escritorio";
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, url] of [["productos", "/admin/productos?id=" + id], ["inventario", "/admin/inventario?branchId=" + branch]]) {
      await page.goto(url);
      await page.locator("main.staff-inventory").waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ": " + width);
      if (screenshots) {
        await mkdir(screenshots, { recursive: true });
        await page.screenshot({ path: join(screenshots, name + "-" + width + ".png"), fullPage: true,
          style: "nextjs-portal { display: none !important; }" });
      }
    }
  }
  console.log("Administración: creación, receta, foto, entrada, mínimos, precio, venta, factura, desactivación, permisos y diseño verificados.");
} catch (error) {
  console.error("Etapa: " + stage);
  throw error;
} finally {
  await browser.close();
  try {
    await db.execute({ sql: "UPDATE branches SET active=0 WHERE id=?", args: [foreignBranch] });
  } finally {
    db.close();
  }
}
