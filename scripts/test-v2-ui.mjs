import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { loginStaffRequest } from "./staff-login.mjs";

const baseURL = new URL(process.argv[2] ?? "http://127.0.0.1:3949");
assert(["127.0.0.1", "localhost"].includes(baseURL.hostname), "Usa el servidor de demostración local.");
assert(/^rosinelda-(?:admin|ops)-demo-/.test(new URL(process.env.TURSO_DATABASE_URL).hostname), "Usa una base Turso aislada de demostración.");
const output = process.env.V2_SCREENSHOTS_DIR;
const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });

async function context(role) {
  const ctx = await browser.newContext({ baseURL: baseURL.origin, reducedMotion: "reduce" });
  if (role === "admin" || role === "cashier" || role === "kitchen") {
    await loginStaffRequest(ctx, role);
  }
  if (role === "customer") {
    assert.equal((await ctx.request.post("/api/cuenta", { data: {
      action: "login", email: "cliente@demo.rosinelda", password: "Rosinelda2026!",
    } })).status(), 200);
  }
  return ctx;
}

try {
  const guest = await context("guest");
  const admin = await context("admin");
  const cashier = await context("cashier");
  const kitchen = await context("kitchen");
  const customer = await context("customer");
  const routes = [
    [guest, "/", "inicio"], [guest, "/catalogo", "catalogo"], [guest, "/constructor", "constructor"],
    [guest, "/registro", "registro"], [guest, "/iniciar-sesion", "login"],
    [admin, "/admin?period=month", "admin"], [admin, "/caja", "caja-admin"],
    [cashier, "/caja", "caja"], [cashier, "/caja/pedidos", "pedidos"],
    [cashier, "/caja/cocina", "cocina-consulta"], [kitchen, "/caja/cocina", "cocina"],
    [customer, "/mis-recompensas", "club"],
  ];
  if (output) await mkdir(output, { recursive: true });
  for (const [ctx, url, name] of routes) {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      const response = await page.goto(url, { waitUntil: "networkidle" });
      assert.equal(response.status(), 200, name);
      assert.equal(await page.locator("main").count(), 1, name + " mantiene un solo landmark principal");
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " desborda a " + width);
      assert(await page.locator("img").evaluateAll((images) => images.every((img) => !img.complete || img.naturalWidth > 0)),
        name + " contiene una imagen rota");
      if (output) await page.screenshot({ path: join(output, name + "-" + width + ".png"),
        fullPage: ["inicio", "caja", "admin"].includes(name), style: "nextjs-portal{display:none!important}" });
    }
    assert.deepEqual(errors, [], name + " emite errores de consola");
    await page.close();
  }

  const sale = await cashier.newPage();
  await sale.setViewportSize({ width: 768, height: 1000 });
  await sale.goto("/caja");
  const input = sale.getByRole("searchbox", { name: "Buscar producto" });
  await input.waitFor();
  await sale.keyboard.press("/");
  assert(await input.evaluate((node) => node === document.activeElement));
  await input.fill("sin coincidencias 781");
  await sale.getByText("No hay productos que coincidan con la búsqueda.").waitFor();
  await input.clear();
  const categoryFilter = sale.getByRole("combobox", { name: "Categoría" });
  await categoryFilter.selectOption("demo-helados");
  assert.equal(await categoryFilter.inputValue(), "demo-helados");
  await sale.getByRole("button", { name: "Agregar Copa Rosinelda", exact: true }).click();
  await sale.getByText("1 en venta").waitFor();
  await sale.getByRole("spinbutton", { name: "Cantidad de Copa Rosinelda" }).waitFor();
  assert(await sale.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (output) await sale.screenshot({ path: join(output, "caja-venta-768.png"), fullPage: true, style: "nextjs-portal{display:none!important}" });

  const operations = await admin.newPage();
  await operations.setViewportSize({ width: 390, height: 950 });
  await operations.goto("/admin");
  await operations.getByRole("navigation", { name: "Período" }).getByRole("link", { name: "Mes actual" }).click();
  await operations.waitForURL("**/admin?period=month");
  const branches = operations.getByRole("navigation", { name: "Sucursal del resumen" });
  await branches.getByRole("link", { name: "Local 1", exact: true }).click();
  await operations.waitForURL((url) => url.searchParams.get("branchId") === "demo-local-1");
  await branches.getByRole("link", { name: "Todas las sucursales" }).click();
  await operations.waitForURL((url) => !url.searchParams.has("branchId"));
  await operations.getByRole("heading", { name: "Ventas cobradas" }).waitFor();
  await operations.getByRole("link", { name: "Esta semana", exact: true }).waitFor();
  await operations.getByRole("heading", { name: "Ventas por categoría" }).waitFor();
  assert.equal(await branches.getByRole("link", { name: "Todas las sucursales" }).getAttribute("aria-current"), "page");
  assert(await operations.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  const shop = await guest.newPage();
  await shop.goto("/");
  assert.equal(await shop.locator(".v2-hero-copy").evaluate((node) => getComputedStyle(node).animationName), "none");
  await shop.getByRole("navigation", { name: "Explorar categorías de la carta" }).getByRole("link", { name: "Café y bebidas" }).click();
  const category = shop.getByRole("button", { name: /^Café y bebidas/i });
  await category.waitFor();
  assert.equal(await category.getAttribute("aria-pressed"), "true");
  await shop.goto("/constructor");
  const scoop = shop.locator(".builder-stage [data-scoop]");
  assert.equal(await scoop.evaluate((node) => getComputedStyle(node).animationName), "none");
  console.log("V2: 32 vistas, CSS responsivo, imágenes, consola, teclado, filtros y movimiento reducido verificados.");
} finally {
  await browser.close();
}
