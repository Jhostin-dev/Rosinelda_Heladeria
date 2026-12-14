import { readFile } from "node:fs/promises";

// Reconciliación de migraciones renombradas.
//
// Cada migración renombrada declara la estructura que debe existir para
// considerarla aplicada. Antes de marcarla como aplicada se comprueban las
// columnas, tablas, índices y vistas. Si la estructura está completa pero el
// nombre no está registrado (porque se aplicó bajo un nombre anterior o quedó
// interrumpida), se reconcilia registrando el nombre nuevo. Si la estructura
// está parcialmente presente, se falla de forma explícita.

export const migrationChecks = {
  "014_customer_identity.sql": [
    { sql: "SELECT 1 FROM pragma_table_info('customer_accounts') WHERE name='identity_digest' AND type='TEXT'", label: "columna customer_accounts.identity_digest TEXT" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='customer_identity_lookups'", label: "tabla customer_identity_lookups" },
    { sql: "SELECT 1 FROM pragma_table_info('customer_identity_lookups') WHERE name='staff_id'", label: "columna customer_identity_lookups.staff_id" },
    { sql: "SELECT 1 FROM pragma_table_info('customer_identity_lookups') WHERE name='branch_id'", label: "columna customer_identity_lookups.branch_id" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='index' AND name='customer_identity_unique'", label: "índice customer_identity_unique" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='index' AND name='customer_identity_lookup_limit'", label: "índice customer_identity_lookup_limit" },
  ],
  "015_admin_catalog_inventory.sql": [
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='admin_product_changes'", label: "tabla admin_product_changes" },
    { sql: "SELECT 1 FROM pragma_table_info('admin_product_changes') WHERE name='product_id'", label: "columna admin_product_changes.product_id" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='inventory_receipts'", label: "tabla inventory_receipts" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='branch_inventory_minimums'", label: "tabla branch_inventory_minimums" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='view' AND name='branch_inventory_status'", label: "vista branch_inventory_status" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='index' AND name='admin_product_changes_product_idx'", label: "índice admin_product_changes_product_idx" },
  ],
  "019_staff_accounts.sql": [
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='staff_accounts'", label: "tabla staff_accounts" },
    { sql: "SELECT 1 FROM pragma_table_info('staff_accounts') WHERE name='email'", label: "columna staff_accounts.email" },
    { sql: "SELECT 1 FROM pragma_table_info('staff_accounts') WHERE name='username'", label: "columna staff_accounts.username" },
    { sql: "SELECT 1 FROM pragma_table_info('staff_accounts') WHERE name='password_hash'", label: "columna staff_accounts.password_hash" },
    { sql: "SELECT 1 FROM pragma_table_info('staff_login_attempts') WHERE name='identifier_hash'", label: "columna staff_login_attempts.identifier_hash" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='staff_account_audit'", label: "tabla staff_account_audit" },
  ],
  "020_demo_environment.sql": [
    { sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name='environment_markers'", label: "tabla environment_markers" },
  ],
  "022_pos_preparation.sql": [
    { sql: "SELECT 1 FROM pragma_table_info('products') WHERE name='requires_preparation' AND type='INTEGER'", label: "columna products.requires_preparation" },
    ...["pos_preparation", "pos_preparation_items", "pos_preparation_events"].map((name) => ({
      sql: `SELECT 1 FROM sqlite_master WHERE type='table' AND name='${name}'`, label: "tabla " + name,
    })),
    { sql: "SELECT 1 FROM sqlite_master WHERE type='index' AND name='pos_preparation_status'", label: "índice pos_preparation_status" },
  ],
  "021_kitchen_role.sql": [
    { sql: "SELECT 1 FROM pragma_table_info('staff_users') WHERE name='job_role' AND type='TEXT'", label: "columna staff_users.job_role TEXT" },
    { sql: "SELECT 1 FROM sqlite_master WHERE type='index' AND name='staff_users_job_role_idx'", label: "índice staff_users_job_role_idx" },
  ],
};

export async function statements(url) {
  const sql = await readFile(url, "utf8");
  return splitSql(sql);
}

// Divide SQL en sentencias sin cortar por punto y coma dentro de comentarios,
// cadenas o identificadores. Un archivo antiguo con `;` en un comentario se
// ejecutaba como sentencia vacía y fallaba con "not an error".
export function splitSql(sql) {
  const chunks = [];
  let start = 0;
  let quote = null;
  let i = 0;
  while (i < sql.length) {
    const char = sql[i];
    const next = sql[i + 1];
    if (quote === null) {
      if (char === "'" || char === '"' || char === "`") quote = char;
      else if (char === "[") quote = "]";
      else if (char === "-" && next === "-") quote = "line";
      else if (char === "/" && next === "*") quote = "block";
      else if (char === ";") {
        chunks.push(sql.slice(start, i));
        start = i + 1;
      }
    } else if (quote === "line") {
      if (char === "\n") quote = null;
    } else if (quote === "block") {
      if (char === "*" && next === "/") { i++; quote = null; }
    } else if (quote === "]") {
      if (char === "]") quote = null;
    } else if (char === quote) {
      if (next === quote) i++;
      else quote = null;
    }
    i++;
  }
  chunks.push(sql.slice(start));
  return chunks
    .map((statement) => statement.trim())
    .filter((statement) => statement && statement.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim());
}

export async function structureReport(db, checks) {
  const present = [];
  const missing = [];
  for (const check of checks) {
    const result = await db.execute(check.sql);
    (result.rows.length ? present : missing).push(check.label);
  }
  return { present, missing };
}

// Aplica las migraciones de `directory` (nombres ya ordenados en `files`).
// Reconoce migraciones renombradas: si su estructura ya está completa, solo
// registra el nombre; si está parcial, falla explícitamente.
export async function migrate(db, { directory, files, log = () => {} }) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  for (const file of [...files].sort()) {
    const found = await db.execute({ sql: "SELECT 1 FROM schema_migrations WHERE name = ?", args: [file] });
    if (found.rows.length) continue;

    const checks = migrationChecks[file];
    if (checks) {
      const { present, missing } = await structureReport(db, checks);
      if (missing.length === 0) {
        await db.execute({ sql: "INSERT INTO schema_migrations(name) VALUES (?) ON CONFLICT(name) DO NOTHING", args: [file] });
        log("reconciliada " + file);
        continue;
      }
      if (present.length > 0) {
        throw new Error(`Migración incompleta ${file}: faltan ${missing.join(", ")}. Revisa la base manualmente.`);
      }
    }

    await db.batch([
      ...await statements(new URL(file, directory)),
      { sql: "INSERT INTO schema_migrations(name) VALUES (?) ON CONFLICT(name) DO NOTHING", args: [file] },
    ], "write");
    log("aplicada " + file);
  }
}
