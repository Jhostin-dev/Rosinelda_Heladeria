import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";
import { evaluateRelease } from "../lib/release/preflight.mjs";

// Preflight estrictamente de solo lectura. No aplica migraciones ni modifica filas.
const requiredMigrations = [
  "001_initial.sql", "002_sales.sql", "003_promotions_loyalty_audit.sql", "004_pos.sql",
  "005_branches.sql", "006_customer_accounts.sql", "007_loyalty_redemption.sql", "008_public_checkout.sql",
  "009_registration_limits.sql", "010_public_order_loyalty.sql", "011_branch_sales.sql", "012_shifts_expenses.sql",
  "013_catalog_publish.sql", "014_customer_identity.sql", "015_admin_catalog_inventory.sql",
  "016_operations_v2.sql", "017_staff_sessions.sql", "018_category_admin.sql",
  "019_staff_accounts.sql", "020_demo_environment.sql", "021_kitchen_role.sql", "022_pos_preparation.sql",
];
const requiredTables = [
  "staff_sessions", "staff_accounts", "staff_account_audit", "environment_markers",
  "inventory_writeoffs", "inventory_transfers", "admin_category_changes", "pos_preparation", "pos_preparation_items", "pos_preparation_events",
];

function incomplete(message) {
  console.log(JSON.stringify({
    status: "incomplete",
    exitCode: 2,
    blockers: [],
    warnings: [],
    queryErrors: [message],
  }, null, 2));
  process.exitCode = 2;
}

let db;
try {
  db = openDatabase();
} catch {
  incomplete("No se pudo abrir la base configurada.");
}
if (!db) {
  incomplete("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN de una base autorizada.");
} else {
  const queryErrors = [];
  const read = async (label, sql) => {
    try {
      return (await db.execute(sql)).rows;
    } catch {
      queryErrors.push(label);
      return null;
    }
  };

  try {
    const appliedRows = await read("schema_migrations", "SELECT name FROM schema_migrations ORDER BY name");
    const objectRows = await read("sqlite_master", "SELECT name FROM sqlite_master WHERE type='table'");
    const integrityRows = await read("integrity_check", "PRAGMA integrity_check");
    const fkRows = await read("foreign_key_check", "PRAGMA foreign_key_check");

    const applied = (appliedRows ?? []).map((row) => String(row.name));
    const missingMigrations = requiredMigrations.filter((name) => !applied.includes(name));
    const tables = new Set((objectRows ?? []).map((row) => String(row.name)));
    const missingTables = requiredTables.filter((name) => !tables.has(name));
    const integrity = integrityRows?.[0]?.integrity_check ?? null;
    const foreignKeyViolations = fkRows === null ? null : fkRows.length;

    let counts = { staffAccounts: null, activeStaffAccounts: null, activeAdmins: null, activeCashiers: null, activeKitchen: null };
    if (tables.has("staff_accounts") && tables.has("staff_users")) {
      const rows = await read("conteo de personal",
        `SELECT
          (SELECT COUNT(*) FROM staff_accounts) AS staff_accounts,
          (SELECT COUNT(*) FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id WHERE s.active=1) AS active_staff_accounts,
          (SELECT COUNT(*) FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id WHERE s.active=1 AND COALESCE(s.job_role,s.role)='admin') AS active_admins,
          (SELECT COUNT(*) FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id WHERE s.active=1 AND COALESCE(s.job_role,s.role)='cashier') AS active_cashiers,
          (SELECT COUNT(*) FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id WHERE s.active=1 AND COALESCE(s.job_role,s.role)='kitchen') AS active_kitchen`);
      const row = rows?.[0];
      if (row) {
        counts = {
          staffAccounts: Number(row.staff_accounts),
          activeStaffAccounts: Number(row.active_staff_accounts),
          activeAdmins: Number(row.active_admins),
          activeCashiers: Number(row.active_cashiers),
          activeKitchen: Number(row.active_kitchen),
        };
      }
    }

    let marker = null;
    if (tables.has("environment_markers")) {
      const rows = await read("marcador demo", "SELECT value FROM environment_markers WHERE key='profile'");
      marker = rows?.[0]?.value ?? null;
    }

    const env = {
      codeLoginDisabled: process.env.STAFF_CODE_LOGIN === "0",
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
      demoLogin: process.env.DEMO_UNIFIED_LOGIN === "1",
      staffDemoLogin: process.env.DEMO_STAFF_LOGIN === "1",
    };
    const evaluation = evaluateRelease({
      missingMigrations,
      missingTables,
      integrity,
      foreignKeyViolations,
      counts,
      marker,
      env,
      queryErrors,
    });
    const database = process.env.TURSO_DATABASE_URL
      ? new URL(process.env.TURSO_DATABASE_URL).hostname
      : "unknown";
    console.log(JSON.stringify({
      database,
      status: evaluation.status,
      exitCode: evaluation.exitCode,
      migrations: { applied: applied.length, missing: missingMigrations },
      tables: { required: requiredTables.length, missing: missingTables },
      integrity,
      foreignKeyViolations,
      marker,
      counts,
      env,
      blockers: evaluation.blockers,
      warnings: evaluation.warnings,
      queryErrors: evaluation.queryErrors,
    }, null, 2));
    if (evaluation.exitCode) process.exitCode = evaluation.exitCode;
  } finally {
    db.close();
  }
}
