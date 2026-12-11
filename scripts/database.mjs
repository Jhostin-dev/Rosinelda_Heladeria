import { readFile } from "node:fs/promises";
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

const db = openDatabase();
if (!db) throw new Error("Define TURSO_DATABASE_URL en .env.local o en el entorno.");

try {
  const name = mode === "migrate" ? "001_initial.sql" : "demo.sql";
  const sql = await readFile(new URL("../db/" + name, import.meta.url), "utf8");
  // Estos archivos contienen sentencias simples, sin puntos y coma en literales.
  const statements = sql.split(";").map((statement) => statement.trim()).filter(Boolean);
  await db.batch(statements, "write");
  console.log(mode === "migrate" ? "Esquema aplicado." : "Datos de demostración disponibles.");
} finally {
  db.close();
}
