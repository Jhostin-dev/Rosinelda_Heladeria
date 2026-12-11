import { readFile, readdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { openDatabase } from "../lib/db/config.mjs";

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

const mode = process.argv[2];
if (!["migrate", "seed"].includes(mode)) throw new Error("Elige migrate o seed.");
if (mode === "seed" && !process.argv.includes("--demo")) {
  throw new Error("Añade --demo para confirmar que el destino es una base de demostración.");
}

const db = openDatabase();
if (!db) throw new Error("Configura las variables privadas de Turso Cloud.");

async function statements(file) {
  const sql = await readFile(file, "utf8");
  // Los archivos de este proyecto contienen sentencias simples.
  return sql.split(";").map((statement) => statement.trim()).filter(Boolean);
}

try {
  if (mode === "migrate") {
    const directory = new URL("../db/migrations/", import.meta.url);
    const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
    await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    for (const file of files) {
      const found = await db.execute({ sql: "SELECT 1 FROM schema_migrations WHERE name = ?", args: [file] });
      if (found.rows.length) continue;

      await db.batch([
        ...await statements(new URL(file, directory)),
        { sql: "INSERT INTO schema_migrations(name) VALUES (?) ON CONFLICT(name) DO NOTHING", args: [file] },
      ], "write");
      console.log("Migración aplicada: " + file);
    }
  } else {
    await db.batch(await statements(new URL("../db/demo.sql", import.meta.url)), "write");
    console.log("Datos de demostración disponibles.");
  }
} catch (error) {
  console.error("No se pudo completar la operación remota. Verifica la conexión, el token de escritura y el orden de migración.");
  if (typeof error.code === "string") console.error("Código de error: " + error.code);
  process.exitCode = 1;
} finally {
  db.close();
}
