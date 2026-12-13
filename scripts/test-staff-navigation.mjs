import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const baseURL = new URL(process.argv[2] ?? "http://127.0.0.1:3959");
assert(["localhost", "127.0.0.1"].includes(baseURL.hostname), "Usa una instancia local con Turso demo.");
const output = process.env.STAFF_NAV_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });

async function login(role, target) {
  const context = await browser.newContext({ baseURL: baseURL.origin, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/iniciar-sesion");
  await page.getByRole("button", { name: "Probar como " + role }).click();
  await page.waitForURL((url) => url.pathname === target);
  return page;
}

async function visit(page, path) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.getByRole("main").getByRole("heading", { level: 1 }).first().waitFor();
  assert.equal(new URL(page.url()).pathname, path);
}

async function noOverflow(page, width) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "Desborde a " + width + " px en " + new URL(page.url()).pathname);
}

async function screenshot(page, name) {
  if (output) await page.screenshot({ path: join(output, name + ".png") });
}

try {
  const admin = await login("administrador", "/admin");
  const errors = [];
  admin.on("pageerror", (error) => errors.push(error.message));
  admin.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await admin.setViewportSize({ width, height: 720 });
    await visit(admin, "/admin");
    const sidebar = admin.getByRole("complementary").filter({ has: admin.getByRole("link", { name: "Abrir punto de venta" }) });
    const cash = sidebar.getByRole("link", { name: "Abrir punto de venta" });
    assert(await cash.isVisible());
    if (width <= 760) {
      const summary = sidebar.locator("summary");
      await summary.focus();
      await admin.keyboard.press("Enter");
      assert(await sidebar.getByRole("link", { name: "Recompensas" }).isVisible());
    } else {
      await admin.evaluate(() => scrollTo(0, 180));
      await cash.scrollIntoViewIfNeeded();
      const rewards = await sidebar.getByRole("link", { name: "Recompensas" }).boundingBox();
      const sale = await cash.boundingBox();
      assert(rewards && sale && rewards.y + rewards.height <= sale.y, "Recompensas y Caja se superponen.");
    }
    await noOverflow(admin, width);
    if (width === 390 || width === 1440) await screenshot(admin, "sidebar-despues-" + width);

    await sidebar.getByRole("link", { name: "Cocina", exact: true }).click();
    await admin.waitForURL("**/caja/cocina");
    const header = admin.getByRole("navigation", { name: "Navegación del personal" });
    assert.equal(await header.getByRole("link", { name: "Cocina", exact: true }).getAttribute("aria-current"), "page");
    await noOverflow(admin, width);
    if (width === 390 || width === 1440) await screenshot(admin, "cocina-nav-despues-" + width);
    await header.getByRole("link", { name: "Administración", exact: true }).click();
    await admin.waitForURL("**/admin");
    await admin.getByRole("link", { name: "Abrir punto de venta" }).click();
    await admin.waitForURL("**/caja");
    assert.equal(await header.getByRole("link", { name: "Nueva venta" }).getAttribute("aria-current"), "page");
    await header.getByRole("link", { name: "Pedidos", exact: true }).click();
    await admin.waitForURL("**/caja/pedidos");
    await header.getByRole("link", { name: "Administración", exact: true }).click();
    await admin.waitForURL("**/admin");
    for (const route of ["/admin/productos", "/admin/inventario", "/admin/empleados", "/admin/finanzas"]) {
      await visit(admin, route);
      assert(await header.getByRole("link", { name: "Administración", exact: true }).isVisible());
      await noOverflow(admin, width);
    }
    console.log("Administrador:", width, "px, ida y vuelta y páginas de gestión");
  }
  assert.deepEqual(errors, [], "Errores del navegador");
  await admin.getByRole("button", { name: "Cerrar sesión" }).click();
  await admin.waitForURL("**/iniciar-sesion");
  await admin.getByRole("navigation", { name: "Navegación del personal" }).waitFor({ state: "hidden" });

  const cashier = await login("cajero", "/caja");
  const cashierHeader = cashier.getByRole("navigation", { name: "Navegación del personal" });
  assert.equal(await cashierHeader.getByRole("link", { name: "Cocina", exact: true }).count(), 0);
  assert.equal(await cashierHeader.getByRole("link", { name: "Administración", exact: true }).count(), 0);
  await cashierHeader.getByRole("link", { name: "Pedidos", exact: true }).click();
  await cashier.waitForURL("**/caja/pedidos");
  await cashier.goto("/caja/cocina");
  await cashier.getByText("Vista de consulta.").waitFor();
  await cashierHeader.getByRole("link", { name: "Nueva venta" }).click();
  await cashier.waitForURL("**/caja");
  const denied = await cashier.request.get("/api/admin/dashboard");
  assert.equal(denied.status(), 403);
  await cashier.goto("/admin", { waitUntil: "domcontentloaded" });
  await cashier.waitForURL("**/caja");
  assert.equal(new URL(cashier.url()).pathname, "/caja");
  await cashier.getByRole("button", { name: "Cerrar sesión" }).click();
  await cashierHeader.waitFor({ state: "hidden" });
  console.log("Cajero: Pedidos, consulta de Cocina, Caja, autorización del servidor y cierre de sesión");

  const kitchen = await login("cocina", "/caja/cocina");
  const kitchenHeader = kitchen.getByRole("navigation", { name: "Navegación del personal" });
  assert.equal(await kitchenHeader.getByRole("link", { name: "Cocina", exact: true }).count(), 1);
  assert.equal(await kitchenHeader.getByRole("link", { name: "Nueva venta", exact: true }).count(), 0);
  assert.equal(await kitchenHeader.getByRole("link", { name: "Administración", exact: true }).count(), 0);
  assert.equal((await kitchen.request.get("/api/caja")).status(), 403);
  assert.equal((await kitchen.request.get("/api/caja/pedidos")).status(), 200);
  await kitchen.goto("/caja");
  await kitchen.waitForURL("**/caja/cocina");
  await kitchen.getByRole("button", { name: "Cerrar sesión" }).click();
  await kitchen.waitForURL("**/iniciar-sesion");
  console.log("Cocina: acceso propio, pedidos y rechazo de caja/administración");
} finally {
  await browser.close();
}
