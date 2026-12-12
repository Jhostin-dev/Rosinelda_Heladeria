import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import "./load-env.mjs";

const baseURL = process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://127.0.0.1:3000";
const screens = process.env.STAFF_SCREENSHOTS_DIR;
const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });
const adminCode = process.env.POS_ADMIN_CODE;
const cashierCode = process.env.POS_CASHIER_CODE;
assert(adminCode && cashierCode, "Configura los códigos del personal de demostración.");

async function login(context, code) {
  const response = await context.request.post("/api/caja", { data: { action: "login", code } });
  assert.equal(response.status(), 200, "La sesión de demostración debe estar disponible.");
}

async function screen(page, name) {
  if (!screens) return;
  await mkdir(screens, { recursive: true });
  await page.screenshot({ path: join(screens, name), fullPage: true, style: "nextjs-portal { display: none !important; }" });
}

try {
  const cashierContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
  const cashier = await cashierContext.newPage();
  await cashier.goto("/");
  await cashier.getByRole("link", { name: "Nuestros helados", exact: true }).first().waitFor();
  await cashier.goto("/caja");
  await cashier.getByLabel("Código de caja").fill(cashierCode);
  await cashier.getByRole("button", { name: "Abrir caja" }).click();
  const nav = cashier.getByRole("navigation", { name: "Navegación del personal" });
  await nav.waitFor();
  await nav.getByRole("img", { name: "La Rosinelda" }).waitFor();
  await cashier.getByRole("heading", { name: "Productos", exact: true }).waitFor();
  assert.equal(await cashier.locator(".site-header:not(.staff-header), .site-footer, .pos-dashboard, .pos-redemptions").count(), 0);
  assert.equal(await nav.getByRole("link", { name: "Administración" }).count(), 0);
  await screen(cashier, "despues-caja-escritorio.png");
  await nav.getByRole("link", { name: "Ventas del día" }).click();
  await cashier.getByRole("heading", { name: "Ventas del día" }).waitFor();
  await nav.getByRole("link", { name: "Recompensas" }).click();
  await cashier.getByRole("heading", { name: "Canje de recompensas" }).waitFor();
  await nav.getByRole("link", { name: "Facturas", exact: true }).click();
  await cashier.getByRole("heading", { name: "Facturas internas" }).waitFor();
  const recent = cashier.getByRole("region", { name: "Historial de facturas" }).getByRole("link").first();
  await recent.waitFor();
  await cashier.getByLabel("Número de factura").fill((await recent.textContent()).trim());
  await cashier.getByRole("button", { name: "Buscar" }).click();
  await cashier.getByRole("heading", { name: /^Factura interna / }).waitFor();
  await cashier.emulateMedia({ media: "print" });
  assert.equal(await nav.isVisible(), false);
  assert.equal(await cashier.getByRole("button", { name: "Imprimir" }).isVisible(), false);
  await cashier.emulateMedia({ media: "screen" });
  for (const [paper, width] of [["58", 58], ["80", 80], ["a4", 210]]) {
    await cashier.getByLabel("Formato de impresión").selectOption(paper);
    const pdf = await PDFDocument.load(await cashier.pdf({ preferCSSPageSize: true }));
    const first = pdf.getPages()[0];
    assert(Math.abs(first.getWidth() * 25.4 / 72 - width) < 1, "Ancho de papel " + paper);
  }
  await cashier.goto("/admin/inventario");
  await cashier.waitForURL("**/caja");
  await cashier.setViewportSize({ width: 390, height: 844 });
  await cashier.getByRole("heading", { name: "Productos", exact: true }).waitFor();
  assert(await cashier.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(cashier, "despues-caja-movil.png");
  await nav.getByRole("button", { name: "Cerrar sesión" }).click();
  await cashier.getByLabel("Código de caja").waitFor();

  const adminContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
  await login(adminContext, adminCode);
  const admin = await adminContext.newPage();
  await admin.goto("/admin");
  await admin.getByRole("heading", { name: "Resumen operativo" }).waitFor();
  await screen(admin, "despues-administracion-escritorio.png");
  await admin.goto("/admin/finanzas");
  await admin.getByRole("heading", { name: "Dashboard financiero" }).waitFor();
  await admin.goto("/admin/inventario");
  await admin.getByRole("heading", { name: "Movimientos recientes" }).waitFor();
  await admin.setViewportSize({ width: 390, height: 844 });
  assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screen(admin, "despues-inventario-movil.png");
  await admin.goto("/admin/inventario?branchId=sucursal-no-autorizada");
  await admin.getByRole("heading", { name: "Inventario", exact: true }).waitFor({ state: "hidden" });

  const baseline = process.env.STAFF_BASELINE_URL;
  if (screens && baseline) {
    const context = await browser.newContext({ baseURL: baseline, viewport: { width: 1440, height: 1000 } });
    await login(context, cashierCode);
    const original = await context.newPage();
    await original.goto("/caja");
    await original.getByRole("heading", { name: "Ventas del día" }).waitFor();
    await screen(original, "antes-caja-escritorio.png");
    await original.setViewportSize({ width: 390, height: 844 });
    await screen(original, "antes-caja-movil.png");
  }
  console.log("Navegación, permisos, impresión en tres tamaños y adaptación móvil verificados.");
} finally {
  await browser.close();
}
