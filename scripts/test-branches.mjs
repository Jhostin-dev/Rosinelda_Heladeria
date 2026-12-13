import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";
import { loginStaffPage } from "./staff-login.mjs";

assert(process.argv.includes("--demo"), "Verifica los permisos únicamente en la base de demostración.");
const address = new URL(process.argv.find((value) => /^https?:\/\//.test(value)) ?? "http://localhost:3000");
assert(address.protocol === "https:" || ["127.0.0.1", "localhost"].includes(address.hostname));
const db = openDatabase();
assert(db, "Configura Turso Cloud antes de ejecutar la prueba.");

const local1 = "demo-local-1";
const local2 = "demo-local-2";
const [cashierAccount] = (await db.execute({
  sql: "SELECT staff_id FROM staff_accounts WHERE email=? COLLATE NOCASE",
  args: [process.env.DEMO_CASHIER_EMAIL],
})).rows;
assert(cashierAccount?.staff_id, "La cuenta demo de cajero debe existir.");
const cashierId = String(cashierAccount.staff_id);
const [cashierRow] = (await db.execute({ sql: "SELECT display_name FROM staff_organizations WHERE staff_id=?", args: [cashierId] })).rows;
const cashierName = String(cashierRow?.display_name ?? "Cajero de demostración");
const screenshots = process.env.BRANCH_SCREENSHOTS_DIR;
const axePath = process.env.BRANCH_AXE_PATH;
let browser;
let admin;
let restore = false;
let step = "preparación";

async function api(context, path, status, data) {
  const response = data === undefined ? await context.request.get(path) : await context.request.post(path, { data });
  assert.equal(response.status(), status, path + " debe responder HTTP " + status);
  return response.json();
}

async function login(page, role) {
  await loginStaffPage(page, role, role === "admin" ? "/admin" : "/caja");
  await page.goto("/sucursales");
  await page.getByRole("navigation", { name: "Tus locales" }).waitFor();
}

async function screenshot(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, name), fullPage: true, animations: "disabled" });
}

async function audit(page) {
  if (!axePath) return;
  await page.addScriptTag({ path: axePath });
  const failures = await page.evaluate(async () => (await window.axe.run({
    runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
  })).violations.map(({ id }) => id));
  assert.deepEqual(failures, []);
}

async function auditCount() {
  const result = await db.execute({
    sql: "SELECT COUNT(*) AS count FROM branch_assignment_events WHERE branch_id=? AND staff_id=?",
    args: [local2, cashierId],
  });
  return result.rows[0].count;
}

try {
  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  admin = await browser.newContext({ baseURL: address.origin, viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const cashier = await browser.newContext({ baseURL: address.origin, viewport: { width: 390, height: 844 }, reducedMotion: "reduce", isMobile: true, hasTouch: true });
  const adminPage = await admin.newPage();
  const cashierPage = await cashier.newPage();
  adminPage.setDefaultTimeout(12000);
  cashierPage.setDefaultTimeout(12000);

  step = "sesiones y aislamiento en el servidor";
  await db.execute({
    sql: "UPDATE staff_branch_assignments SET active=0 WHERE staff_id=? AND branch_id=?",
    args: [cashierId, local2],
  });
  const assignment = { branchId: local2, staffId: cashierId, active: true };
  await api(cashier, "/api/sucursales", 401);
  await api(cashier, "/api/sucursales", 401, assignment);
  await login(adminPage, "admin");
  const all = await api(admin, "/api/sucursales", 200);
  assert.deepEqual(all.branches.map((branch) => branch.id), [local1, local2]);
  const second = await api(admin, "/api/sucursales?branchId=" + local2, 200);
  const starter = second.cashiers.find((member) => member.id === cashierId);
  assert(starter && !starter.assigned, "La prueba requiere el cajero de demostración asignado únicamente a Local 1.");
  await login(cashierPage, "cashier");
  const own = await api(cashier, "/api/sucursales", 200);
  assert.deepEqual(own.branches.map((branch) => branch.id), [local1]);
  const detail = await api(cashier, "/api/sucursales?branchId=" + local1, 200);
  assert.deepEqual(detail.cashiers, []);
  await api(cashier, "/api/sucursales?branchId=" + local2, 403);
  await api(cashier, "/api/sucursales", 403, { ...assignment, role: "admin" });
  await api(cashier, "/api/caja?branch_id=" + local2, 403);
  await api(cashier, "/api/caja", 403, { action: "checkout", branch_id: local2 });
  await api(cashier, "/api/caja", 200);

  step = "asignación desde el panel y auditoría idempotente";
  const events = await auditCount();
  await adminPage.getByRole("button", { name: /Local 2/ }).click();
  await adminPage.getByRole("heading", { name: "Local 2" }).waitFor();
  restore = true;
  await adminPage.getByRole("button", { name: "Asignar acceso a " + cashierName, exact: true }).click();
  await adminPage.getByText("Asignación activada.", { exact: true }).waitFor();
  const updated = await api(cashier, "/api/sucursales?branchId=" + local2, 200);
  assert.equal(updated.branch.name, "Local 2");
  assert.deepEqual(updated.cashiers, []);
  await api(admin, "/api/sucursales", 200, assignment);
  assert.equal(await auditCount(), events + 1);
  // La ficha y la caja del local asignado son accesibles para el cajero.
  const secondPos = await api(cashier, "/api/caja?branchId=" + local2, 200);
  assert.equal(secondPos.branchId, local2);
  assert.equal(secondPos.branchName, "Local 2");
  for (const width of [1024, 768, 390, 1440]) {
    await adminPage.setViewportSize({ width, height: 1000 });
    assert(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await audit(adminPage);
  await screenshot(adminPage, "sucursales-admin.png");
  await adminPage.getByRole("button", { name: "Retirar acceso a " + cashierName, exact: true }).click();
  await adminPage.getByText("Asignación retirada.", { exact: true }).waitFor();
  await api(cashier, "/api/sucursales?branchId=" + local2, 403);
  await api(cashier, "/api/caja?branchId=" + local2, 403);
  assert.equal(await auditCount(), events + 2);
  restore = false;

  step = "compatibilidad móvil y reglas relacionales";
  await cashierPage.reload();
  await cashierPage.getByRole("heading", { name: "Local 1", exact: true }).waitFor();
  assert(await cashierPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await cashierPage.getByRole("button", { name: /Local 2/ }).count(), 0);
  await audit(cashierPage);
  await screenshot(cashierPage, "sucursales-cajero-movil.png");

  const id = "verify-" + randomUUID();
  const tx = await db.transaction("write");
  try {
    await tx.execute({ sql: "INSERT INTO organizations(id,name) VALUES (?,?)", args: [id, "Organización ficticia de verificación"] });
    await tx.execute({ sql: "INSERT INTO branches(id,organization_id,code,name) VALUES (?,?,'X01','Local ficticio')", args: [id, id] });
    await assert.rejects(() => tx.execute({
      sql: "INSERT INTO staff_branch_assignments(staff_id,branch_id,organization_id,updated_by) VALUES (?,?,?,?)",
      args: [cashierId, id, id, "demo-pos-admin"],
    }), (error) => /CONSTRAINT/.test(error.code ?? "") || /foreign key constraint failed/i.test(error.message));
  } finally {
    await tx.rollback();
  }
  assert.equal((await db.execute({ sql: "SELECT id FROM organizations WHERE id=?", args: [id] })).rows.length, 0);
  assert.equal((await db.execute("PRAGMA foreign_key_check")).rows.length, 0);
  console.log("Turso y Edge: sesiones, roles, asignación y revocación, idempotencia, aislamiento entre organizaciones y caja de Local 1 verificados.");
} catch (error) {
  console.error("La prueba falló en " + step + ".");
  if (error instanceof Error) console.error(error.message.split("\n").slice(0, 5).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    if (restore && admin) await api(admin, "/api/sucursales", 200, { branchId: local2, staffId: cashierId, active: false });
  } finally {
    await browser?.close();
    db.close();
  }
}
