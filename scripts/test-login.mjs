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

const client = { identifier: process.env.DEMO_CLIENT_EMAIL, password: process.env.DEMO_CLIENT_PASSWORD };
const cashier = { identifier: process.env.DEMO_CASHIER_EMAIL, password: process.env.DEMO_CASHIER_PASSWORD };
const kitchen = { identifier: process.env.DEMO_KITCHEN_EMAIL, password: process.env.DEMO_KITCHEN_PASSWORD };
const admin = { identifier: process.env.DEMO_ADMIN_EMAIL, password: process.env.DEMO_ADMIN_PASSWORD };
for (const [name, value] of Object.entries({ client, cashier, admin })) {
  assert(value.identifier && value.password, "Configura las credenciales demo de " + name + ".");
}
const demoEnabled = process.env.DEMO_UNIFIED_LOGIN === "1";
const staffDemoEnabled = demoEnabled && process.env.DEMO_STAFF_LOGIN === "1";
const kitchenDemoEnabled = staffDemoEnabled && Boolean(kitchen.identifier && kitchen.password);
const screenshots = process.env.LOGIN_SCREENSHOTS_DIR;
const db = openDatabase();
assert(db, "Configura la base aislada de Turso.");
const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });
let stage = "preparación";
let createdEmployeeId = "";

async function context() {
  return browser.newContext({ baseURL: base.origin, reducedMotion: "reduce" });
}

async function signIn(ctx, credentials) {
  return ctx.request.post("/api/auth/login", { data: credentials });
}

async function fillAndSubmit(page, credentials, expectedUrl) {
  await page.getByLabel("Correo electrónico o usuario").fill(credentials.identifier);
  await page.getByLabel("Contraseña", { exact: true }).fill(credentials.password);
  await Promise.all([
    page.waitForURL(expectedUrl),
    page.getByRole("button", { name: "Iniciar sesión" }).click(),
  ]);
}

try {
  await db.execute("DELETE FROM customer_sessions WHERE customer_id='demo-pos-cliente'");
  await db.execute("DELETE FROM staff_login_attempts");
  await db.execute("UPDATE staff_sessions SET expires_at=datetime('now','-1 minute') WHERE revoked_at IS NULL");

  stage = "pantalla única";
  const guest = await context();
  const page = await guest.newPage();
  await page.goto("/iniciar-sesion?access=admin", { waitUntil: "networkidle" });
  assert.equal((await page.getByRole("heading", { level: 1 }).textContent())?.trim(), "Bienvenido a Rosinelda");
  assert.equal(await page.locator("input[name='access-role']").count(), 0, "No debe existir selector de rol en el formulario.");
  assert.equal(await page.getByLabel("Correo electrónico o usuario").inputValue(), "");
  assert.equal(await page.getByLabel("Contraseña", { exact: true }).inputValue(), "");
  assert.equal(await page.getByRole("link", { name: "Crear cuenta" }).count(), 1);
  const html = await page.content();
  assert.equal(html.includes(client.password), false, "La contraseña demo no debe llegar al HTML.");
  assert.equal(html.includes(cashier.password), false, "La contraseña de cajero no debe llegar al HTML.");
  if (kitchen.password) assert.equal(html.includes(kitchen.password), false, "La contraseña de cocina no debe llegar al HTML.");
  assert.equal(html.includes(admin.password), false, "La contraseña administrativa no debe llegar al HTML.");
  assert.equal(await page.locator(".unified-demo-card").count(), 4, "La sección de demos conserva cuatro tarjetas.");
  assert.equal(await page.getByRole("button", { name: "Probar como cliente" }).isEnabled(), demoEnabled);
  assert.equal(await page.getByRole("button", { name: "Probar como cajero" }).isEnabled(), staffDemoEnabled);
  assert.equal(await page.getByRole("button", { name: "Probar como cocina" }).isEnabled(), kitchenDemoEnabled);
  assert.equal(await page.getByRole("button", { name: "Probar como administrador" }).isEnabled(), staffDemoEnabled);
  assert.equal(await page.locator(".unified-login-panel").evaluate((node) => getComputedStyle(node).animationName), "none");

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
    await page.screenshot({ path: join(screenshots, "acceso-demos-390.png"), fullPage: true,
      style: "nextjs-portal{display:none!important}" });
  }

  stage = "cliente válido";
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/iniciar-sesion?next=//evil.example", { waitUntil: "networkidle" });
  await page.getByLabel("Correo electrónico o usuario").fill(client.identifier);
  await page.getByLabel("Contraseña", { exact: true }).fill(client.password);
  await Promise.all([
    page.waitForURL("**/mi-cuenta"),
    page.getByLabel("Contraseña", { exact: true }).press("Enter"),
  ]);
  assert.equal((await guest.request.get("/api/cuenta")).status(), 200);
  assert.equal((await guest.request.get("/api/caja")).status(), 401);
  assert.equal((await guest.request.post("/api/cuenta", { data: { action: "logout" } })).status(), 200);
  assert.equal((await (await guest.request.get("/api/cuenta")).json()).customer, null);

  stage = "credenciales incorrectas";
  const wrong = await context();
  let response = await signIn(wrong, { identifier: admin.identifier, password: "Incorrecta2026!" });
  assert.equal(response.status(), 401);
  assert.match((await response.json()).error, /incorrectos/);
  assert.equal((await wrong.request.get("/api/caja")).status(), 401);
  await wrong.close();

  stage = "cajero válido y límites";
  const cashierContext = await context();
  const cashierPage = await cashierContext.newPage();
  await cashierPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
  await fillAndSubmit(cashierPage, cashier, "**/caja");
  assert.equal((await cashierContext.request.get("/api/caja")).status(), 200);
  await cashierPage.goto("/admin");
  await cashierPage.waitForURL("**/caja");
  assert.equal((await cashierContext.request.get("/api/admin/dashboard")).status(), 403);
  assert.equal((await cashierContext.request.post("/api/caja", { data: { action: "logout" } })).status(), 200);
  assert.equal((await cashierContext.request.get("/api/caja")).status(), 401);
  await cashierContext.close();

  if (kitchenDemoEnabled) {
    stage = "cocina válida y límites de módulo";
    const kitchenContext = await context();
    const kitchenPage = await kitchenContext.newPage();
    await kitchenPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
    await fillAndSubmit(kitchenPage, kitchen, "**/caja/cocina");
    assert.equal((await kitchenContext.request.get("/api/caja/pedidos")).status(), 200);
    assert.equal((await kitchenContext.request.get("/api/caja")).status(), 403);
    assert.equal((await kitchenContext.request.post("/api/caja", { data: { action: "checkout" } })).status(), 403);
    assert.equal((await kitchenContext.request.get("/api/admin/dashboard")).status(), 403);
    const forbidden = await kitchenContext.request.post("/api/caja/pedidos/00000000-0000-0000-0000-000000000000", { data: { action: "confirm" } });
    assert.equal(forbidden.status(), 403);
    await kitchenPage.goto("/admin");
    await kitchenPage.waitForURL("**/caja/cocina");
    assert.equal((await kitchenContext.request.post("/api/caja", { data: { action: "logout" } })).status(), 200);
    await kitchenContext.close();
  }

  stage = "administrador válido";
  const adminContext = await context();
  const adminPage = await adminContext.newPage();
  await adminPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
  await fillAndSubmit(adminPage, admin, "**/admin");
  assert.equal((await adminContext.request.get("/api/admin/dashboard")).status(), 200);
  assert.equal((await adminPage.goto("/admin/empleados")).status(), 200);

  stage = "manipulación de rol desde el navegador";
  const tamper = await context();
  response = await tamper.request.post("/api/auth/login", {
    data: { ...cashier, role: "admin", expectedRole: "admin", destination: "/admin" },
  });
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).role, "cashier");
  assert.equal((await tamper.request.get("/api/admin/dashboard")).status(), 403);
  await tamper.close();

  stage = "ciclo de vida de una cuenta individual";
  const suffix = Date.now().toString(36);
  const employee = {
    name: "Empleado Prueba " + suffix,
    email: `prueba.${suffix}@demo.rosinelda`,
    username: `prueba.${suffix}`,
    password: "PruebaSegura2026!",
  };
  response = await adminContext.request.post("/api/admin/empleados", { form: {
    action: "create", name: employee.name, email: employee.email, username: employee.username,
    role: "cashier", password: employee.password, branch: "demo-local-1",
  } });
  assert.equal(response.status(), 200, await response.text());
  const created = await response.json();
  const employeeId = created.employee.id;
  createdEmployeeId = employeeId;

  const employeeContext = await context();
  response = await signIn(employeeContext, { identifier: employee.username, password: employee.password });
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).role, "cashier");
  assert.equal((await employeeContext.request.get("/api/caja")).status(), 200);

  response = await adminContext.request.post("/api/admin/empleados", { form: { action: "deactivate", id: employeeId } });
  assert.equal(response.status(), 200);
  assert.equal((await employeeContext.request.get("/api/caja")).status(), 401, "La sesión existente debe quedar revocada.");
  response = await signIn(employeeContext, { identifier: employee.email, password: employee.password });
  assert.equal(response.status(), 401, "Un empleado desactivado no debe iniciar sesión.");

  response = await adminContext.request.post("/api/admin/empleados", { form: { action: "reactivate", id: employeeId } });
  assert.equal(response.status(), 200);
  const reactivated = await context();
  response = await signIn(reactivated, { identifier: employee.email, password: employee.password });
  assert.equal(response.status(), 200);
  response = await adminContext.request.post("/api/admin/empleados", {
    form: { action: "password", id: employeeId, password: "NuevaSegura2026!" },
  });
  assert.equal(response.status(), 200);
  assert.equal((await reactivated.request.get("/api/caja")).status(), 401, "Cambiar la contraseña debe revocar sesiones.");
  response = await signIn(employeeContext, { identifier: employee.email, password: employee.password });
  assert.equal(response.status(), 401, "La contraseña anterior debe dejar de funcionar.");
  const updated = await context();
  response = await signIn(updated, { identifier: employee.email, password: "NuevaSegura2026!" });
  assert.equal(response.status(), 200);
  await adminContext.request.post("/api/admin/empleados", { form: { action: "deactivate", id: employeeId } });
  await employeeContext.close();
  await reactivated.close();
  await updated.close();

  stage = "demostraciones bloqueadas sin marca";
  await db.execute("DELETE FROM environment_markers WHERE key='profile'");
  const noMarker = await context();
  response = await noMarker.request.post("/api/caja", { data: { action: "demo-login", role: "admin" } });
  assert.equal(response.status(), 403);
  response = await noMarker.request.post("/api/cuenta", { data: { action: "demo-login" } });
  assert.equal(response.status(), 403);
  await noMarker.close();
  await db.execute("INSERT INTO environment_markers(key,value) VALUES('profile','demo-isolated') ON CONFLICT(key) DO UPDATE SET value='demo-isolated'");

  stage = "demostraciones";
  if (demoEnabled) {
    const demoClient = await context();
    const demoClientPage = await demoClient.newPage();
    await demoClientPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
    await Promise.all([
      demoClientPage.waitForURL("**/mi-cuenta"),
      demoClientPage.getByRole("button", { name: "Probar como cliente" }).click(),
    ]);
    assert.equal((await demoClient.request.get("/api/cuenta")).status(), 200);
    await demoClient.close();
  }
  if (staffDemoEnabled) {
    const demoCashier = await context();
    const demoCashierPage = await demoCashier.newPage();
    await demoCashierPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
    await Promise.all([
      demoCashierPage.waitForURL("**/caja"),
      demoCashierPage.getByRole("button", { name: "Probar como cajero" }).click(),
    ]);
    assert.equal((await demoCashier.request.get("/api/caja")).status(), 200);
    const demoAdmin = await context();
    const demoAdminPage = await demoAdmin.newPage();
    await demoAdminPage.goto("/iniciar-sesion", { waitUntil: "networkidle" });
    await Promise.all([
      demoAdminPage.waitForURL("**/admin"),
      demoAdminPage.getByRole("button", { name: "Probar como administrador" }).click(),
    ]);
    assert.equal((await demoAdmin.request.get("/api/admin/dashboard")).status(), 200);
    await demoCashier.close();
    await demoAdmin.close();
  }

  stage = "sesiones expiradas";
  const expiredCustomer = await context();
  response = await signIn(expiredCustomer, { identifier: client.identifier, password: client.password });
  assert.equal(response.status(), 200);
  await db.execute("DELETE FROM customer_sessions WHERE customer_id='demo-pos-cliente'");
  const expiredPage = await expiredCustomer.newPage();
  await expiredPage.goto("/mi-cuenta");
  await expiredPage.waitForURL("**/iniciar-sesion");
  await expiredCustomer.close();

  await db.execute("UPDATE staff_sessions SET expires_at=datetime('now','-1 minute') WHERE revoked_at IS NULL");
  assert.equal((await adminContext.request.get("/api/caja")).status(), 401);
  await adminContext.close();
  await guest.close();

  console.log("Acceso unificado: credenciales, rol automático, empleados, revocación, demos, teclado y responsive verificados.");
} catch (error) {
  console.error("Falló la verificación en: " + stage);
  throw error;
} finally {
  await browser.close();
  try {
    if (createdEmployeeId) {
      await db.execute({ sql: "DELETE FROM staff_sessions WHERE staff_id=?", args: [createdEmployeeId] });
      await db.execute({ sql: "DELETE FROM staff_account_audit WHERE staff_id=?", args: [createdEmployeeId] });
      await db.execute({ sql: "DELETE FROM staff_branch_assignments WHERE staff_id=?", args: [createdEmployeeId] });
      await db.execute({ sql: "DELETE FROM staff_organizations WHERE staff_id=?", args: [createdEmployeeId] });
      await db.execute({ sql: "DELETE FROM staff_accounts WHERE staff_id=?", args: [createdEmployeeId] });
      await db.execute({ sql: "DELETE FROM staff_users WHERE id=?", args: [createdEmployeeId] });
    }
    await db.execute("DELETE FROM customer_sessions WHERE customer_id='demo-pos-cliente'");
    await db.execute("DELETE FROM staff_login_attempts");
    await db.execute("UPDATE staff_sessions SET expires_at=datetime('now','-1 minute') WHERE revoked_at IS NULL");
  } finally {
    db.close();
  }
}
