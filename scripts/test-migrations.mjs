import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { createClient } from "@libsql/client";
import { migrate, splitSql, statements } from "../db/migrations/reconcile.mjs";

const directory = new URL("../db/migrations/", import.meta.url);
const allFiles = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
const baseFiles = allFiles.filter((name) => /^0(0[1-9]|1[0-3])_/.test(name)); // 001..013

function newDb() {
  return createClient({ url: ":memory:" });
}

async function applyStatements(db, url) {
  for (const statement of await statements(url)) {
    await db.execute(statement);
  }
}

async function record(db, name) {
  await db.execute({ sql: "INSERT INTO schema_migrations(name) VALUES (?)", args: [name] });
}

async function recorded(db) {
  const result = await db.execute("SELECT name FROM schema_migrations ORDER BY name");
  return result.rows.map((row) => String(row.name));
}

let passed = 0;
function ok(label) {
  passed++;
  console.log("  ✔ " + label);
}

// 0) El separador respeta comentarios, cadenas y punto y coma
{
  assert.deepEqual(splitSql("-- comentario; con punto y coma\nCREATE TABLE x(y TEXT);\nSELECT 'a;b';"), [
    "-- comentario; con punto y coma\nCREATE TABLE x(y TEXT)",
    "SELECT 'a;b'",
  ]);
  assert.deepEqual(splitSql("-- solo; comentario\n"), []);
  ok("el separador ignora puntos y coma en comentarios y cadenas");
}

// 1) Base limpia
{
  const db = newDb();
  const events = [];
  await migrate(db, { directory, files: allFiles, log: (m) => events.push(m) });
  const names = await recorded(db);
  assert.equal(names.length, allFiles.length, "base limpia aplica todas las migraciones");
  assert(names.includes("014_customer_identity.sql") && names.includes("015_admin_catalog_inventory.sql")
    && names.includes("016_operations_v2.sql") && names.includes("017_staff_sessions.sql")
    && names.includes("018_category_admin.sql") && names.includes("019_staff_accounts.sql")
    && names.includes("020_demo_environment.sql"));
  assert.equal(events.filter((e) => e.startsWith("aplicada")).length, allFiles.length);
  ok(`base limpia aplica las ${allFiles.length} migraciones`);
  db.close();
}

// 2) Base con historial antiguo (nombres anteriores registrados)
{
  const db = newDb();
  await migrate(db, { directory, files: baseFiles }); // 001..013 (incluye 013_catalog)
  // Simula que la identidad se aplicó como 013_customer_identity y el admin como 014_admin.
  await applyStatements(db, new URL("014_customer_identity.sql", directory));
  await record(db, "013_customer_identity.sql");
  await applyStatements(db, new URL("015_admin_catalog_inventory.sql", directory));
  await record(db, "014_admin_catalog_inventory.sql");

  const events = [];
  await migrate(db, { directory, files: allFiles, log: (m) => events.push(m) });
  const names = await recorded(db);
  assert(names.includes("014_customer_identity.sql") && names.includes("015_admin_catalog_inventory.sql"),
    "se reconcilian los nombres nuevos");
  assert(events.some((e) => e.includes("reconciliada 014_customer_identity.sql")));
  assert(events.some((e) => e.includes("reconciliada 015_admin_catalog_inventory.sql")));
  ok("base con historial antiguo se reconcilia sin error");
  db.close();
}

// 3) Base con nombres nuevos (sin cambios)
{
  const db = newDb();
  await migrate(db, { directory, files: allFiles });
  const before = (await recorded(db)).length;
  const events = [];
  await migrate(db, { directory, files: allFiles, log: (m) => events.push(m) });
  assert.equal((await recorded(db)).length, before, "sin migraciones nuevas");
  assert.equal(events.length, 0, "segunda pasada no hace nada");
  ok("base con nombres nuevos no reaplica");
  db.close();
}

// 4) Migración interrumpida (estructura aplicada sin registrar el nombre)
{
  const db = newDb();
  await migrate(db, { directory, files: baseFiles });
  await applyStatements(db, new URL("014_customer_identity.sql", directory)); // sin registrar
  const events = [];
  await migrate(db, { directory, files: allFiles, log: (m) => events.push(m) });
  assert((await recorded(db)).includes("014_customer_identity.sql"), "se reconcilia la migración interrumpida");
  assert(events.some((e) => e.includes("reconciliada 014_customer_identity.sql")));
  ok("migración interrumpida se reconcilia");
  db.close();
}

// 5) Esquema incompatible (estructura parcial) debe fallar explícitamente
{
  const db = newDb();
  await migrate(db, { directory, files: baseFiles });
  // Solo la columna, sin la tabla ni los índices.
  await db.execute("ALTER TABLE customer_accounts ADD COLUMN identity_digest TEXT");
  let failed = false;
  try {
    await migrate(db, { directory, files: allFiles });
  } catch (error) {
    failed = true;
    assert.match(String(error.message), /Migración incompleta 014_customer_identity\.sql/);
    assert.match(String(error.message), /customer_identity_lookups/);
  }
  assert(failed, "el esquema incompatible debe fallar");
  ok("esquema incompatible falla explícitamente con detalle");
  db.close();
}

// 6) Segunda ejecución idempotente
{
  const db = newDb();
  await migrate(db, { directory, files: allFiles });
  await migrate(db, { directory, files: allFiles });
  const names = await recorded(db);
  assert.equal(names.length, allFiles.length, "no se duplican migraciones");
  assert.equal(new Set(names).size, names.length, "nombres únicos");
  ok(`segunda ejecución es idempotente (${allFiles.length} únicas)`);
  db.close();
}

console.log(`Migraciones verificadas: ${passed}/7 escenarios.`);
