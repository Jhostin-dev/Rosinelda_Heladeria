import { randomInt as identityRandomInt } from "node:crypto";
function syntheticIdentity() {
  const prefix = "00" + String(identityRandomInt(6_000_000)).padStart(7, "0");
  const sum = [...prefix].reduce((total, digit, index) => { const n = Number(digit) * (index % 2 ? 1 : 2); return total + (n > 9 ? n - 9 : n); }, 0);
  return prefix + ((10 - sum % 10) % 10);
}
const syntheticNumber = syntheticIdentity();
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

assert(process.argv.includes("--demo"), "La prueba escribe intentos ficticios. Usa una base de demostración y añade --demo.");
const base = new URL(process.argv.find((arg) => /^https?:\/\//.test(arg)) ?? "http://localhost:3000");
assert(base.protocol === "https:" || ["localhost", "127.0.0.1"].includes(base.hostname), "Usa HTTPS o localhost.");
const db = openDatabase();
assert(db, "Configura las variables privadas de Turso Cloud.");

const ip = "203.0.113.77";
const ipHash = createHash("sha256").update("rosinelda-customer-ip:" + ip).digest("hex");
const staffIp = "203.0.113.88";
const staffIpHash = createHash("sha256").update("rosinelda-staff-ip:" + staffIp).digest("hex");
const email = "seguridad.prueba@demo.rosinelda";

async function cleanup() {
  await db.execute({ sql: "DELETE FROM customer_registration_attempts WHERE ip_hash=?", args: [ipHash] });
  await db.execute({ sql: "DELETE FROM staff_login_attempts WHERE ip_hash=?", args: [staffIpHash] });
  const emailHash = createHash("sha256").update("rosinelda-customer-login:" + email).digest("hex");
  await db.execute({ sql: "DELETE FROM customer_registration_attempts WHERE email_hash=?", args: [emailHash] });
  const account = await db.execute({ sql: `SELECT c.id FROM customers c JOIN customer_accounts a ON a.customer_id=c.id WHERE a.email=?`, args: [email] });
  const customer = account.rows[0];
  if (customer) {
    const id = String(customer.id);
    await db.execute({ sql: "DELETE FROM customer_sessions WHERE customer_id=?", args: [id] });
    await db.execute({ sql: "DELETE FROM customer_accounts WHERE customer_id=?", args: [id] });
    await db.execute({ sql: "DELETE FROM customers WHERE id=?", args: [id] });
  }
}

let browser;
try {
  await cleanup();
  for (let index = 0; index < 20; index++) {
    await db.execute({
      sql: "INSERT INTO customer_registration_attempts(id,email_hash,ip_hash,successful) VALUES (?,?,?,1)",
      args: [randomUUID(), "security-fixture", ipHash],
    });
  }

  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const context = await browser.newContext({ baseURL: base.origin, extraHTTPHeaders: { "x-forwarded-for": ip } });
  const limited = await context.request.post("/api/cuenta", {
    data: { action: "register", identity: syntheticNumber, name: "Intento limitado", email, password: "Rosinelda2026!" },
  });
  assert.equal(limited.status(), 429);

  const crossOrigin = await context.request.post("/api/cuenta", {
    headers: { Origin: "https://example.invalid" },
    data: { action: "register", identity: syntheticNumber, name: "Origen inválido", email: "origen@demo.rosinelda", password: "Rosinelda2026!" },
  });
  assert.equal(crossOrigin.status(), 403);

  const home = await context.request.get("/");
  assert.equal(home.status(), 200);
  assert.equal(home.headers()["x-powered-by"], undefined);
  assert.equal(home.headers()["x-content-type-options"], "nosniff");
  assert.equal(home.headers()["x-frame-options"], "DENY");

  const robots = await (await context.request.get("/robots.txt")).text();
  assert.match(robots, /Disallow: \/caja/);
  assert.match(robots, /Disallow: \/checkout/);
  assert.match(robots, /Disallow: \/api\//);

  const staffCode = process.env.POS_ADMIN_CODE;
  assert(staffCode?.length >= 16, "Configura POS_ADMIN_CODE para verificar la sesión de personal.");
  const staffContext = await browser.newContext({ baseURL: base.origin, extraHTTPHeaders: { "x-forwarded-for": staffIp } });
  const opened = await staffContext.request.post("/api/caja", { data: { action: "login", code: staffCode } });
  assert.equal(opened.status(), 200);
  const token = (await staffContext.cookies()).find((cookie) => cookie.name === "rosinelda_pos")?.value;
  assert(token, "La sesión de personal debe entregar una cookie HttpOnly.");
  assert.equal((await staffContext.request.get("/api/caja")).status(), 200);
  assert.equal((await staffContext.request.post("/api/caja", { data: { action: "logout" } })).status(), 200);
  const revoked = await fetch(new URL("/api/caja", base), { headers: { cookie: "rosinelda_pos=" + token } });
  assert.equal(revoked.status, 401, "El cierre debe revocar la sesión en el servidor.");
  await staffContext.close();

  const limitedContext = await browser.newContext({ baseURL: base.origin, extraHTTPHeaders: { "x-forwarded-for": staffIp } });
  for (let index = 0; index < 10; index++) {
    const failed = await limitedContext.request.post("/api/caja", { data: { action: "login", code: "codigo-invalido-" + index } });
    assert.equal(failed.status(), 401);
  }
  const blocked = await limitedContext.request.post("/api/caja", { data: { action: "login", code: "codigo-invalido-final" } });
  assert.equal(blocked.status(), 429, "El undécimo intento fallido debe limitarse.");
  await limitedContext.close();

  console.log("Seguridad: límite de registro, origen, encabezados, robots, sesión revocable y límite de acceso verificados.");
} catch (error) {
  console.error("La prueba de seguridad falló.");
  if (error instanceof Error) console.error(error.message.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("No se pudo limpiar la prueba de seguridad: " + (error instanceof Error ? error.message : String(error)));
  }
  await browser?.close();
  db.close();
}
