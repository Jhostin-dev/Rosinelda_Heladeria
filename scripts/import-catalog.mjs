import { readFile } from "node:fs/promises";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

// Importa el catálogo oficial de forma idempotente y no destructiva.
// Uso (PowerShell):
//   node scripts/import-catalog.mjs --yes
// Requiere confirmación explícita y rechaza bases que parezcan de producción
// salvo que se fuerce con --force (nunca recomendado).

const confirm = process.argv.includes("--yes");
const force = process.argv.includes("--force");
const databaseUrl = process.env.TURSO_DATABASE_URL?.trim() || "";

if (!confirm) {
  console.error("Añade --yes para confirmar la importación del catálogo.");
  process.exitCode = 1;
}

const looksProduction = !/(dev|demo|preview|test|local|staging)/i.test(databaseUrl);
if (looksProduction && !force) {
  console.error(
    "La base apuntada no parece de desarrollo/preview. Usa --force solo si estás seguro; nunca importes en producción sin revisar.",
  );
  process.exitCode = 1;
}

if (process.exitCode) process.exit(process.exitCode);

const db = openDatabase();
if (!db) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");

const sqlFile = new URL("../db/catalog/official-catalog.sql", import.meta.url);
const statements = (await readFile(sqlFile, "utf8"))
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

try {
  for (const statement of statements) {
    await db.execute(statement);
  }

  const [{ rows: [productCount] }, { rows: [categoryCount] }, { rows: [imageCount] }] =
    await Promise.all([
      db.execute("SELECT COUNT(*) AS n FROM products WHERE is_demo = 0"),
      db.execute("SELECT COUNT(*) AS n FROM categories WHERE id NOT LIKE 'demo-%' AND active = 1"),
      db.execute("SELECT COUNT(*) AS n FROM product_images WHERE product_id IN (SELECT id FROM products WHERE is_demo = 0)"),
    ]);

  console.log("Catálogo oficial importado (idempotente).");
  console.log(`  Productos oficiales: ${productCount.n}`);
  console.log(`  Categorías oficiales: ${categoryCount.n}`);
  console.log(`  Fotografías de portada: ${imageCount.n}`);
  console.log("Los productos están visibles pero con precio pendiente de validación (no comprables).");
} catch (error) {
  console.error("No se pudo importar el catálogo. Revisa la conexión y el token de escritura.");
  if (typeof error.code === "string") console.error("Código de error: " + error.code);
  process.exitCode = 1;
} finally {
  db.close();
}
