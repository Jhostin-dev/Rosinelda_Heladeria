import { createHmac } from "node:crypto";
import { createClient } from "@libsql/client";
import { hashPassword, verifyPassword } from "../lib/customers/password";
import { validIdentity } from "../lib/customers/identity-format";

const env = process.env;
if (env.PREVIEW_DB_CONFIRM !== "rosinelda-preview" || !process.argv.includes("--demo")) throw new Error("Confirma la base Preview.");
const endpoint = (value: string) => new URL(value.replace(/^(libsql|turso):/i, "https:"));
const url = endpoint(env.PREVIEW_TURSO_DATABASE_URL ?? "");
if (env.VERCEL_ENV === "production" || url.protocol !== "https:" || !url.hostname.endsWith(".turso.io")
  || url.username || url.password || url.pathname !== "/" || url.search || url.hash || url.port
  || (env.TURSO_DATABASE_URL && url.origin === endpoint(env.TURSO_DATABASE_URL).origin)) throw new Error("Usa una base Preview independiente.");
const { PREVIEW_TURSO_AUTH_TOKEN, CUSTOMER_IDENTITY_SECRET, DEMO_CUSTOMER_PASSWORD, DEMO_CUSTOMER_IDENTITY, POS_ADMIN_CODE, POS_CASHIER_CODE } = env;
if (!PREVIEW_TURSO_AUTH_TOKEN || !CUSTOMER_IDENTITY_SECRET || CUSTOMER_IDENTITY_SECRET.length < 32
  || !DEMO_CUSTOMER_PASSWORD || DEMO_CUSTOMER_PASSWORD.length < 16 || DEMO_CUSTOMER_PASSWORD.length > 128
  || !DEMO_CUSTOMER_IDENTITY?.startsWith("00") || !validIdentity(DEMO_CUSTOMER_IDENTITY, true)
  || !POS_ADMIN_CODE || POS_ADMIN_CODE.length < 16 || !POS_CASHIER_CODE || POS_CASHIER_CODE.length < 16 || POS_ADMIN_CODE === POS_CASHIER_CODE) {
  throw new Error("Configura los secretos privados y un identificador sintético válido de provincia 00.");
}

async function seed() {
  const db = createClient({ url: url.origin, authToken: PREVIEW_TURSO_AUTH_TOKEN });
  try {
    const staff = await db.execute("SELECT role FROM staff_users WHERE active=1 AND id IN ('demo-pos-admin','demo-pos-cashier')");
    if (new Set(staff.rows.map((row) => row.role)).size !== 2) throw new Error("Aplica primero el seed Preview de personal.");
    const digest = createHmac("sha256", CUSTOMER_IDENTITY_SECRET!).update("rosinelda-identity:v1:" + DEMO_CUSTOMER_IDENTITY).digest("hex");
    const tx = await db.transaction("write");
    try {
      const { rows } = await tx.execute("SELECT password_hash,identity_digest FROM customer_accounts WHERE customer_id='demo-club-private'");
      if (rows.length) {
        if (rows[0].identity_digest !== digest || !await verifyPassword(DEMO_CUSTOMER_PASSWORD!, String(rows[0].password_hash))) {
          throw new Error("La cuenta demo existente requiere sus valores privados originales.");
        }
      } else {
        await tx.execute("INSERT INTO customers(id,account_code) VALUES ('demo-club-private','ROS-DEMO42')");
        await tx.execute({ sql: "INSERT INTO customer_accounts(customer_id,email,display_name,password_hash,identity_digest) VALUES ('demo-club-private','club@example.invalid','Cliente Club Demo',?,?)", args: [await hashPassword(DEMO_CUSTOMER_PASSWORD!), digest] });
      }
      await tx.commit();
      console.log("Perfiles demo preparados. El cliente usa club@example.invalid.");
    } finally { if (!tx.closed) await tx.rollback(); }
  } finally { db.close(); }
}

seed().catch(() => { console.error("No se pudo preparar la cuenta en Preview. Revisa el seed previo, la conexión y los secretos."); process.exitCode = 1; });
