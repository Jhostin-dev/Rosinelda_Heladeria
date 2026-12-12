import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

assert(process.argv.includes("--demo"), "Usa --demo con una base aislada.");
const databaseHost = new URL(process.env.TURSO_DATABASE_URL ?? "").hostname;
assert(/^rosinelda-(?:ops|admin)-demo-/.test(databaseHost),
  "Esta prueba inicia sesiones y solo admite una base aislada rosinelda-ops-demo o rosinelda-admin-demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://127.0.0.1:3945");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");

const adminCode = process.env.POS_ADMIN_CODE;
const cashierCode = process.env.POS_CASHIER_CODE;
assert(adminCode?.length >= 16 && cashierCode?.length >= 16, "Configura los códigos privados de personal.");
const demoClient = { email: "cliente@demo.rosinelda", password: "Rosinelda2026!" };
const demoEnabled = process.env.DEMO_UNIFIED_LOGIN === "1";
const staffDemoEnabled = demoEnabled && process.env.DEMO_STAFF_LOGIN === "1";
const screenshots = process.env.LOGIN_SCREENSHOTS_DIR;
const db = openDatabase();
assert(db, "Configura la base aislada de Turso.");

const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });
let stage = "preparación";

async function context() {
  return browser.newContext({ baseURL: base.origin, reducedMotion: "reduce" });
}

async function expireCustomerSessions() {
  await db.execute("DELETE FROM customer_sessions WHERE customer_id='demo-pos-cliente'");
}

async function expireStaffSessions() {
  await db.execute("UPDATE staff_sessions SET expires_at=datetime('now','-1 minute') WHERE revoked_at IS NULL");
}

try {
  await expireCustomerSessions();
  await expireStaffSessions();

  stage = "pantalla unificada";
  const guest = await context();
  const page = await guest.newPage();
  await page.goto("/iniciar-sesion", { waitUntil: "networkidle" });
  assert.equal((await page.getByRole("heading", { level: 1 }).textContent())?.trim(), "Bienvenido a Rosinelda");
  assert.equal(await page.locator(".access-card").count(), 3);
  for (const label of ["Cliente", "Cajero", "Administrador"]) {
    assert.equal(await page.getByRole("radio", { name: new RegExp(label, "i") }).count(), 1, label);
  }
  assert.equal(await page.getByLabel("Correo electrónico").inputValue(), "");
  assert.equal(await page.getByLabel("Contraseña", { exact: true }).inputValue(), "");
  const html = await page.content();
  assert.equal(html.includes(demoClient.password), false, "La contraseña demo no debe llegar al HTML.");
  assert.equal(html.includes(adminCode), false, "El código administrativo no debe llegar al HTML.");
  assert.equal(html.includes(cashierCode), false, "El código de cajero no debe llegar al HTML.");
  const demoButtons = page.locator(".unified-demo-button");
  assert.equal(await demoButtons.count(), 3);
  assert.equal(await demoButtons.nth(0).isEnabled(), demoEnabled);
  assert.equal(await demoButtons.nth(1).isEnabled(), staffDemoEnabled);
  assert.equal(await demoButtons.nth(2).isEnabled(), staffDemoEnabled);

  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto("/iniciar-sesion", { waitUntil: "networkidle" });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde a " + width);
      await page.screenshot({ path: join(screenshots, "acceso-" + width + ".png"), fullPage: true,
        style: "nextjs-portal{display:none!important}" });
    }
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.locator(".access-card").filter({ hasText: "Administrador" }).click();
    await page.getByLabel("Código de acceso").waitFor();
    await page.screenshot({ path: join(screenshots, "acceso-admin-390.png"), fullPage: true,
      style: "nextjs-portal{display:none!important}" });
  }

  stage = "selector con teclado";
  await page.goto("/iniciar-sesion", { waitUntil: "networkidle" });
  await page.locator('input[name="access-role"][value="client"]').focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("heading", { name: "Acceso de cajero" }).waitFor();
  assert.equal(await page.locator('input[name="access-role"]:checked').getAttribute("value"), "cashier");
  await page.keyboard.press("ArrowDown");
  await page.getByRole("heading", { name: "Acceso de administrador" }).waitFor();
  assert.equal(await page.locator('input[name="access-role"]:checked').getAttribute("value"), "admin");

  stage = "credenciales inválidas del cliente";
  await page.goto("/iniciar-sesion?access=client", { waitUntil: "networkidle" });
  await page.getByLabel("Correo electrónico").fill(demoClient.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("Incorrecta2026");
  await page.getByRole("button", { name: "Entrar a mi cuenta" }).click();
  const loginError = page.locator(".customer-form-error");
  await loginError.waitFor();
  assert.match(await loginError.textContent() ?? "", /Correo o contraseña incorrectos/);

  stage = "cliente correcto";
  await page.getByLabel("Contraseña", { exact: true }).fill(demoClient.password);
  await Promise.all([
    page.waitForURL("**/mi-cuenta"),
    page.getByRole("button", { name: "Entrar a mi cuenta" }).click(),
  ]);
  assert.equal((await guest.request.get("/api/cuenta")).status(), 200);
  assert.equal((await guest.request.get("/api/caja")).status(), 401);
  assert.equal((await guest.request.post("/api/cuenta", { data: { action: "logout" } })).status(), 200);
  assert.equal((await guest.request.get("/api/cuenta")).status(), 200);
  assert.equal((await (await guest.request.get("/api/cuenta")).json()).customer, null);

  stage = "cajero correcto y límites de administración";
  const cashier = await context();
  const cashierPage = await cashier.newPage();
  await cashierPage.goto("/iniciar-sesion?access=cashier", { waitUntil: "networkidle" });
  await cashierPage.getByLabel("Código de acceso").fill(cashierCode);
  await Promise.all([
    cashierPage.waitForURL("**/caja"),
    cashierPage.getByRole("button", { name: "Entrar a caja" }).click(),
  ]);
  assert.equal((await cashier.request.get("/api/caja")).status(), 200);
  await cashierPage.goto("/admin");
  await cashierPage.waitForURL("**/caja");
  assert.equal((await cashier.request.get("/api/admin/dashboard")).status(), 403);
  assert.equal((await cashier.request.post("/api/caja", { data: { action: "logout" } })).status(), 200);
  assert.equal((await cashier.request.get("/api/caja")).status(), 401);
  await cashier.close();

  stage = "cajero no puede elegir administración";
  const mismatch = await context();
  const mismatchPage = await mismatch.newPage();
  await mismatchPage.goto("/iniciar-sesion?access=admin", { waitUntil: "networkidle" });
  await mismatchPage.getByLabel("Código de acceso").fill(cashierCode);
  await mismatchPage.getByRole("button", { name: "Entrar a administración" }).click();
  const denied = mismatchPage.locator(".customer-form-error");
  await denied.waitFor();
  assert.match(await denied.textContent() ?? "", /pertenece a caja/);
  assert.equal((await mismatch.request.get("/api/caja")).status(), 401);
  await mismatch.close();

  stage = "administrador correcto";
  const admin = await context();
  const adminPage = await admin.newPage();
  await adminPage.goto("/iniciar-sesion?access=admin", { waitUntil: "networkidle" });
  await adminPage.getByLabel("Código de acceso").fill(adminCode);
  await Promise.all([
    adminPage.waitForURL("**/admin"),
    adminPage.getByRole("button", { name: "Entrar a administración" }).click(),
  ]);
  assert.equal((await admin.request.get("/api/admin/dashboard")).status(), 200);

  stage = "cliente no accede a rutas internas";
  const anonymous = await context();
  assert.equal((await anonymous.request.get("/api/caja")).status(), 401);
  assert.equal((await anonymous.request.get("/api/finanzas")).status(), 401);
  const anonymousPage = await anonymous.newPage();
  await anonymousPage.goto("/admin");
  await anonymousPage.waitForURL("**/caja");
  await anonymous.close();

  stage = "demostraciones";
  if (demoEnabled) {
    const demoClientContext = await context();
    const demoClientPage = await demoClientContext.newPage();
    await demoClientPage.goto("/iniciar-sesion?access=client", { waitUntil: "networkidle" });
    await Promise.all([
      demoClientPage.waitForURL("**/mi-cuenta"),
      demoClientPage.getByRole("button", { name: /Demo cliente/ }).click(),
    ]);
    assert.equal((await demoClientContext.request.get("/api/cuenta")).status(), 200);
    await demoClientContext.close();
  }
  if (staffDemoEnabled) {
    const demoStaffContext = await context();
    const demoStaffPage = await demoStaffContext.newPage();
    await demoStaffPage.goto("/iniciar-sesion?access=cashier", { waitUntil: "networkidle" });
    await Promise.all([
      demoStaffPage.waitForURL("**/caja"),
      demoStaffPage.getByRole("button", { name: /Demo cajero/ }).click(),
    ]);
    assert.equal((await demoStaffContext.request.get("/api/caja")).status(), 200);
    const demoAdminContext = await context();
    const demoAdminPage = await demoAdminContext.newPage();
    await demoAdminPage.goto("/iniciar-sesion?access=admin", { waitUntil: "networkidle" });
    await Promise.all([
      demoAdminPage.waitForURL("**/admin"),
      demoAdminPage.getByRole("button", { name: /Demo administrador/ }).click(),
    ]);
    assert.equal((await demoAdminContext.request.get("/api/admin/dashboard")).status(), 200);
    await demoStaffContext.close();
    await demoAdminContext.close();
  }

  stage = "sesiones expiradas";
  const expiredCustomer = await context();
  const expiredLogin = await expiredCustomer.request.post("/api/cuenta", {
    data: { action: "login", email: demoClient.email, password: demoClient.password },
  });
  assert.equal(expiredLogin.status(), 200);
  await expireCustomerSessions();
  const expiredCustomerPage = await expiredCustomer.newPage();
  await expiredCustomerPage.goto("/mi-cuenta");
  await expiredCustomerPage.waitForURL("**/iniciar-sesion**");
  await expiredCustomer.close();

  await expireStaffSessions();
  assert.equal((await admin.request.get("/api/caja")).status(), 401);
  await admin.close();
  await guest.close();

  console.log("Acceso unificado: cliente, cajero, administrador, límites, demos, expiración, teclado y responsive verificados.");
} catch (error) {
  console.error("Falló la verificación en: " + stage);
  throw error;
} finally {
  await browser.close();
  try {
    await expireCustomerSessions();
    await expireStaffSessions();
  } finally {
    db.close();
  }
}
