import { readFile, readdir } from "node:fs/promises";
import { createClient } from "@libsql/client";

const databaseUrl = process.env.PREVIEW_TURSO_DATABASE_URL?.trim();
const authToken = process.env.PREVIEW_TURSO_AUTH_TOKEN?.trim();
const confirmation = process.env.PREVIEW_DB_CONFIRM?.trim();
const seed = process.argv.includes("--seed");
const seedConfirmed = process.argv.includes("--demo");

if (!databaseUrl || !authToken) {
  throw new Error("Configura PREVIEW_TURSO_DATABASE_URL y PREVIEW_TURSO_AUTH_TOKEN. No uses las variables de producción.");
}
if (confirmation !== "rosinelda-preview") {
  throw new Error('Define PREVIEW_DB_CONFIRM="rosinelda-preview" para confirmar que el destino es la base Preview.');
}
if (seed && !seedConfirmed) {
  throw new Error("El seed solo se aplica con --seed --demo.");
}
if (process.env.TURSO_DATABASE_URL?.trim() === databaseUrl) {
  throw new Error("La URL Preview coincide con TURSO_DATABASE_URL. Usa una base separada.");
}

const url = new URL(databaseUrl.replace(/^(turso|libsql):/i, "https:"));
if (url.protocol !== "https:" || !url.hostname.endsWith(".turso.io")
  || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) {
  throw new Error("PREVIEW_TURSO_DATABASE_URL debe ser una URL de Turso Cloud sin credenciales ni rutas.");
}

const db = createClient({ url: url.origin, authToken });
const directory = new URL("../db/migrations/", import.meta.url);

async function statements(file) {
  const sql = await readFile(file, "utf8");
  return sql.split(";").map((statement) => statement.trim()).filter(Boolean);
}

try {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
  const applied = [];
  for (const file of files) {
    const found = await db.execute({ sql: "SELECT 1 FROM schema_migrations WHERE name=?", args: [file] });
    if (found.rows.length) continue;
    await db.batch([
      ...await statements(new URL(file, directory)),
      { sql: "INSERT INTO schema_migrations(name) VALUES (?)", args: [file] },
    ], "write");
    applied.push(file);
  }

  if (seed) {
    await db.batch(await statements(new URL("../db/demo.sql", import.meta.url)), "write");
  }

  const { rows: [summary] } = await db.execute(`SELECT
    (SELECT COUNT(*) FROM schema_migrations) AS migrations,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') AS tables,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='view') AS views`);
  const { rows: broken } = await db.execute("PRAGMA foreign_key_check");
  if (broken.length) throw new Error("La base Preview tiene " + broken.length + " violaciones de claves foráneas.");

  console.log(JSON.stringify({
    database: url.hostname,
    applied,
    migrations: summary.migrations,
    tables: summary.tables,
    views: summary.views,
    seeded: seed,
    foreignKeyViolations: broken.length,
  }, null, 2));
} finally {
  db.close();
}
