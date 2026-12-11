import { randomInt as identityRandomInt } from "node:crypto";
function syntheticIdentity() {
  const prefix = "00" + String(identityRandomInt(10_000_000)).padStart(7, "0");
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
const email = "seguridad.prueba@demo.rosinelda";

async function cleanup() {
  await db.execute({ sql: "DELETE FROM customer_registration_attempts WHERE ip_hash=?", args: [ipHash] });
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

  console.log("Seguridad: límite de registro, origen, encabezados y robots verificados.");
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
