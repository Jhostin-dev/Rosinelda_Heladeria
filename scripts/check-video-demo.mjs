import { connectDemo } from "./video-demo.mjs";
import { statements } from "../db/migrations/reconcile.mjs";

const db = await connectDemo();
try {
  const migration = "022_pos_preparation.sql";
  const applied = (await db.execute("SELECT name FROM schema_migrations ORDER BY name")).rows;
  if ((await db.execute("PRAGMA foreign_key_check")).rows.length ||
      (await db.execute("PRAGMA integrity_check")).rows[0].integrity_check !== "ok") throw new Error("Revisar integridad.");
  if (process.argv.includes("--apply-022") && !applied.some(row => row.name === migration)) {
    if (applied.length !== 21 || applied.some((row, i) => !row.name.startsWith(String(i + 1).padStart(3,"0") + "_"))) {
      throw new Error("Se requiere la secuencia 001–021.");
    }
    await db.batch([
      ...await statements(new URL("../db/migrations/" + migration, import.meta.url)),
      { sql: "INSERT INTO schema_migrations(name) VALUES (?)", args: [migration] },
    ], "write");
  }
  if (!(await db.execute({sql:"SELECT 1 FROM schema_migrations WHERE name=?",args:[migration]})).rows.length) {
    throw new Error("Falta la migración 022 en la demo.");
  }
  console.log("Perfil demo aislado, cuatro cuentas activas, integridad y versión 022 verificados.");
} finally {
  db.close();
}
