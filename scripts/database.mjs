import { readFile, readdir } from "node:fs/promises";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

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

// Tolerante a reejecución: si una base ya tiene la columna, tabla o índice
// (por ejemplo, porque aplicó la migración bajo un nombre anterior), se omite
// la sentencia en lugar de abortar.
function alreadyExists(error) {
  const message = String(error?.message ?? error);
  return /duplicate column name|already exists/i.test(message);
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

      // Aplicar cada sentencia de forma idempotente: los objetos ya existentes
      // se omiten sin error, para que bases con historial previo no fallen.
      for (const statement of await statements(new URL(file, directory))) {
        try {
          await db.execute(statement);
        } catch (error) {
          if (alreadyExists(error)) continue;
          throw error;
        }
      }
      await db.execute({ sql: "INSERT INTO schema_migrations(name) VALUES (?) ON CONFLICT(name) DO NOTHING", args: [file] });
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
