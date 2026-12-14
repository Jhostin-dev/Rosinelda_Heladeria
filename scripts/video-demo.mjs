import { openDatabase } from "../lib/db/config.mjs";

export const demoUrl = "libsql://rosinelda-ops-demo-jhostin-dev.aws-sa-east-1.turso.io";
export const required = [
  "TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "CUSTOMER_IDENTITY_SECRET",
  ...["CLIENT", "ADMIN", "CASHIER", "KITCHEN"].flatMap(role =>
    ["EMAIL", "PASSWORD"].map(field => "DEMO_" + role + "_" + field)),
];

export async function connectDemo() {
  const env = process.env;
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length) throw new Error("Faltan " + missing.join(", "));
  if (env.TURSO_DATABASE_URL !== demoUrl || env.ROSINELDA_DATA_MODE !== "demo"
      || env.NODE_ENV === "production" || env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production"
      || env.DEMO_UNIFIED_LOGIN !== "1" || env.DEMO_STAFF_LOGIN !== "1"
      || env.CUSTOMER_IDENTITY_SECRET.length < 32) throw new Error("Destino o configuración de demostración inválidos.");
  const db = openDatabase();
  if (!db) throw new Error("Falta el cliente de demostración.");
  try {
    const marker = await db.execute("SELECT value FROM environment_markers WHERE key='profile'");
    if (marker.rows[0]?.value !== "demo-isolated") throw new Error("Falta el marcador de aislamiento.");
    for (const role of ["admin", "cashier", "kitchen", "client"]) {
      const query = role === "client"
        ? "SELECT 1 FROM customer_accounts a JOIN customers c ON c.id=a.customer_id WHERE c.active=1 AND a.email=?"
        : `SELECT 1 FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id
           WHERE s.active=1 AND a.email=? AND COALESCE(s.job_role,s.role)=?`;
      const email = env["DEMO_" + role.toUpperCase() + "_EMAIL"];
      if (!(await db.execute({ sql: query, args: role === "client" ? [email] : [email, role] })).rows.length) {
        throw new Error("Cuenta demo inactiva o ausente para " + role);
      }
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
