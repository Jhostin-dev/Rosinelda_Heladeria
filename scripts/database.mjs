import { readdir } from "node:fs/promises";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";
import { migrate, statements } from "../db/migrations/reconcile.mjs";

const mode = process.argv[2];
if (!["migrate", "seed"].includes(mode)) throw new Error("Elige migrate o seed.");
if (mode === "seed" && !process.argv.includes("--demo")) {
  throw new Error("Añade --demo para confirmar que el destino es una base de demostración.");
}

const db = openDatabase();
if (!db) throw new Error("Configura las variables privadas de Turso Cloud.");

try {
  if (mode === "migrate") {
    const directory = new URL("../db/migrations/", import.meta.url);
    const files = (await readdir(directory)).filter((name) => /^\d{3}_.+\.sql$/.test(name));
    await migrate(db, { directory, files, log: (msg) => console.log("Migración " + msg) });
  } else {
    await db.batch(await statements(new URL("../db/demo.sql", import.meta.url)), "write");
    console.log("Datos de demostración disponibles.");
  }
} catch (error) {
  console.error("No se pudo completar la operación remota. Verifica la conexión, el token de escritura y el orden de migración.");
  if (typeof error.code === "string") console.error("Código de error: " + error.code);
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  db.close();
}
