import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createClient } from "@libsql/client";
import { splitSql } from "../db/migrations/reconcile.mjs";

const directory = new URL("../db/migrations/", import.meta.url);
const seedFile = new URL("../db/demo.sql", import.meta.url);

async function statements(url) {
  return splitSql(await readFile(url, "utf8"));
}

const db = createClient({ url: ":memory:" });
const applied = [];

try {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
  const baseline = [
    "001_initial.sql",
    "002_sales.sql",
    "003_promotions_loyalty_audit.sql",
    "004_pos.sql",
    "005_branches.sql",
    "006_customer_accounts.sql",
    "007_loyalty_redemption.sql",
    "008_public_checkout.sql",
    "009_registration_limits.sql",
    "010_public_order_loyalty.sql",
    "011_branch_sales.sql",
    "012_shifts_expenses.sql",
  ];
  assert.deepEqual(files.slice(0, baseline.length), baseline, "Las migraciones base deben estar completas y ordenadas.");
  assert(files.includes("013_catalog_publish.sql") && files.includes("014_customer_identity.sql") && files.includes("015_admin_catalog_inventory.sql"),
    "Faltan las migraciones de catálogo, identidad de cliente e inventario administrativo.");
  assert(files.includes("016_operations_v2.sql"), "Falta la migración de operaciones v2.");
  assert(files.includes("017_staff_sessions.sql"), "Falta la migración de sesiones de personal.");
  assert(files.includes("018_category_admin.sql"), "Falta la migración de administración de categorías.");
  assert(files.includes("019_staff_accounts.sql"), "Falta la migración de cuentas de personal.");
  assert(files.includes("020_demo_environment.sql"), "Falta la migración de marcador de demostración.");

  async function migrate() {
    for (const name of files) {
      const found = await db.execute({ sql: "SELECT 1 FROM schema_migrations WHERE name=?", args: [name] });
      if (found.rows.length) continue;
      await db.batch([
        ...await statements(new URL(name, directory)),
        { sql: "INSERT INTO schema_migrations(name) VALUES (?)", args: [name] },
      ], "write");
      applied.push(name);
    }
  }

  await migrate();
  assert.equal(applied.length, files.length, "La primera ejecución debe aplicar todas las migraciones.");
  await migrate();
  assert.equal(applied.length, files.length, "Una segunda ejecución no debe repetir migraciones.");

  const firstSeed = await statements(seedFile);
  await db.batch(firstSeed, "write");
  await db.batch(firstSeed, "write");

  const { rows: [objects] } = await db.execute(`SELECT
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') AS tables,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='view') AS views`);
  assert(objects.tables >= 58 && objects.views >= 4, "Faltan objetos del esquema base.");

  const { rows: [seed] } = await db.execute(`SELECT
    (SELECT COUNT(*) FROM schema_migrations) AS migrations,
    (SELECT COUNT(*) FROM products WHERE id='demo-copa-rosinelda' AND active=1 AND is_demo=1 AND purchasable=1) AS products,
    (SELECT COUNT(*) FROM branches WHERE id IN ('demo-local-1','demo-local-2') AND active=1) AS branches,
    (SELECT COUNT(*) FROM stock_movements WHERE id LIKE 'demo-opening-%') AS opening_l1,
    (SELECT COUNT(*) FROM stock_movements WHERE id LIKE 'demo-l2-opening-%') AS opening_l2,
    (SELECT COUNT(*) FROM customer_accounts WHERE customer_id='demo-pos-cliente') AS customers,
    (SELECT COUNT(*) FROM loyalty_rewards WHERE id='demo-recompensa-helado') AS rewards`);
  assert.deepEqual({ ...seed }, {
    migrations: files.length, products: 1, branches: 2, opening_l1: 7, opening_l2: 7, customers: 1, rewards: 1,
  });

  const { rows: [columns] } = await db.execute(`SELECT
    (SELECT COUNT(*) FROM pragma_table_info('orders') WHERE name='branch_id') AS branch_id,
    (SELECT COUNT(*) FROM pragma_table_info('orders') WHERE name='shift_id') AS shift_id,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inventory_writeoffs') AS writeoffs,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inventory_transfers') AS transfers,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='staff_sessions') AS staff_sessions,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='admin_category_changes') AS category_changes,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='staff_accounts') AS staff_accounts,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='environment_markers') AS demo_marker`);
  assert.deepEqual({ ...columns }, {
    branch_id: 1, shift_id: 1, writeoffs: 1, transfers: 1, staff_sessions: 1, category_changes: 1, staff_accounts: 1,
    demo_marker: 1,
  });

  const { rows: broken } = await db.execute("PRAGMA foreign_key_check");
  assert.equal(broken.length, 0, "La base recién migrada no debe tener violaciones de claves foráneas.");

  console.log(JSON.stringify({
    migrations: seed.migrations,
    tables: objects.tables,
    views: objects.views,
    seed,
    foreignKeyViolations: broken.length,
    idempotentMigrations: true,
    idempotentSeed: true,
  }, null, 2));
} finally {
  db.close();
}
