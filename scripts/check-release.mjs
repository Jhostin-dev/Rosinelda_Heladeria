import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

// Comprobación de lanzamiento: solo lectura. No aplica migraciones ni modifica filas.
const required = [
  "001_initial.sql", "002_sales.sql", "003_promotions_loyalty_audit.sql", "004_pos.sql",
  "005_branches.sql", "006_customer_accounts.sql", "007_loyalty_redemption.sql", "008_public_checkout.sql",
  "009_registration_limits.sql", "010_public_order_loyalty.sql", "011_branch_sales.sql", "012_shifts_expenses.sql",
  "013_catalog_publish.sql", "014_customer_identity.sql", "015_admin_catalog_inventory.sql",
  "016_operations_v2.sql", "017_staff_sessions.sql", "018_category_admin.sql",
  "019_staff_accounts.sql", "020_demo_environment.sql",
];
const requiredTables = [
  "staff_sessions", "staff_accounts", "staff_account_audit", "environment_markers",
  "inventory_writeoffs", "inventory_transfers", "admin_category_changes",
];

const db = openDatabase();
if (!db) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN de una base autorizada.");
const safe = async (sql) => {
  try { return (await db.execute(sql)).rows; } catch { return null; }
};
const tableExists = async (name) => Boolean((await safe(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='${name.replaceAll("'", "''")}'`))?.length);
const count = async (name) => tableExists(name).then(async (exists) => exists
  ? Number((await safe(`SELECT COUNT(*) AS count FROM "${name.replaceAll('"', '""')}"`))?.[0]?.count ?? 0)
  : null);

try {
  const applied = ((await safe("SELECT name FROM schema_migrations ORDER BY name")) ?? []).map((row) => String(row.name));
  const missing = required.filter((name) => !applied.includes(name));
  const extra = applied.filter((name) => !required.includes(name));
  const tables = new Set(((await safe("SELECT name FROM sqlite_master WHERE type='table'")) ?? []).map((row) => String(row.name)));
  const missingTables = requiredTables.filter((name) => !tables.has(name));
  const integrityRow = (await safe("PRAGMA integrity_check"))?.[0]?.integrity_check ?? "unavailable";
  const foreignKeys = ((await safe("PRAGMA foreign_key_check")) ?? []).length;
  const marker = tables.has("environment_markers")
    ? (await safe("SELECT value FROM environment_markers WHERE key='profile'"))?.[0]?.value ?? null
    : null;
  const counts = {
    products: await count("products"),
    orders: await count("orders"),
    stock_movements: await count("stock_movements"),
    staff_users: await count("staff_users"),
    staff_accounts: await count("staff_accounts"),
  };
  const env = {
    turso: Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN),
    adminCode: Boolean(process.env.POS_ADMIN_CODE?.length >= 16),
    cashierCode: Boolean(process.env.POS_CASHIER_CODE?.length >= 16),
    codeLoginDisabled: process.env.STAFF_CODE_LOGIN === "0",
    blob: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
    demoLogin: process.env.DEMO_UNIFIED_LOGIN === "1",
    staffDemoLogin: process.env.DEMO_STAFF_LOGIN === "1",
  };

  console.log(JSON.stringify({
    database: new URL(process.env.TURSO_DATABASE_URL).hostname,
    migrations: { applied: applied.length, missing, extra },
    tables: { required: requiredTables.length, missing: missingTables },
    integrity: integrityRow,
    foreignKeyViolations: foreignKeys,
    marker,
    counts,
    env,
    warnings: [
      ...(missing.length ? ["Faltan migraciones; el código desplegado puede requerir tablas ausentes."] : []),
      ...(counts.staff_accounts === null || counts.staff_accounts === 0 ? ["No hay cuentas individuales de personal; el login unificado de personal no puede funcionar."] : []),
      ...(env.codeLoginDisabled && (counts.staff_accounts === null || counts.staff_accounts === 0) ? ["STAFF_CODE_LOGIN=0 sin cuentas individuales deja el acceso de personal bloqueado."] : []),
      ...(marker === "demo-isolated" ? ["La marca demo-isolated está presente; no debe existir en la base comercial."] : []),
    ],
  }, null, 2));
  if (missing.length || missingTables.length || integrityRow !== "ok" || foreignKeys > 0) process.exitCode = 1;
} finally {
  db.close();
}
