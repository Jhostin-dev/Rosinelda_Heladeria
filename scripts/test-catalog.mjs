import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

// Verificación del catálogo oficial (solo lectura, idempotente).
// Comprueba que la importación publicó productos únicos, visibles y
// con precio pendiente, sin duplicar y sin volverlos comprables por error.

const db = openDatabase();
if (!db) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");

const failures = [];
function check(condition, message) {
  if (condition) {
    console.log("  ✔ " + message);
  } else {
    console.log("  ✘ " + message);
    failures.push(message);
  }
}

try {
  const products = (await db.execute(
    "SELECT id, name, category_id, price_cents, active, purchasable, is_demo, featured FROM products ORDER BY id",
  )).rows;

  const official = products.filter((p) => p.is_demo === 0);
  const demo = products.filter((p) => p.is_demo === 1);

  console.log("Productos");
  check(official.length === 21, `21 productos oficiales (hay ${official.length})`);

  const ids = new Set(official.map((p) => p.id));
  check(ids.size === official.length, "identificadores oficiales únicos");

  const names = new Set(official.map((p) => p.name));
  check(names.size === official.length, "nombres oficiales únicos");

  const pending = official.every((p) => p.price_cents === 0 && p.purchasable === 0);
  check(pending, "todos los productos oficiales tienen precio pendiente (price=0, purchasable=0)");

  const visible = official.every((p) => p.active === 1);
  check(visible, "todos los productos oficiales están visibles (active=1)");

  const noFeatured = official.every((p) => p.featured === 0);
  check(noFeatured, "ningún producto sin precio figura como destacado");

  check(demo.length === 1 && demo[0].purchasable === 1 && demo[0].price_cents > 0,
    "el producto de demostración conserva su precio y sigue comprable");

  const categories = (await db.execute("SELECT id, name FROM categories ORDER BY id")).rows;
  const officialCategories = categories.filter((c) => !c.id.startsWith("demo-"));
  const expectedCategories = ["cafe", "copas", "crepes-waffles", "desayunos", "especialidades", "frozen-granizados", "helados"];
  check(expectedCategories.every((id) => officialCategories.some((c) => c.id === id)),
    `7 categorías oficiales presentes (hay ${officialCategories.length})`);

  const orphan = official.filter((p) => !categories.some((c) => c.id === p.category_id));
  check(orphan.length === 0, "ningún producto oficial apunta a una categoría inexistente");

  const images = (await db.execute(
    "SELECT product_id FROM product_images WHERE product_id IN (SELECT id FROM products WHERE is_demo = 0)",
  )).rows;
  const withImage = new Set(images.map((r) => r.product_id));
  const withoutImage = official.filter((p) => !withImage.has(p.id)).map((p) => p.id);
  check(withoutImage.length === 1 && withoutImage[0] === "mocaccino",
    `20 de 21 con fotografía; solo «mocaccino» sin foto (falta: ${withoutImage.join(", ") || "ninguno"})`);

  const gallery = (await db.execute("SELECT product_id, position FROM product_gallery_images")).rows;
  const duplicateGallery = new Set(gallery.map((g) => g.product_id + ":" + g.position));
  check(duplicateGallery.size === gallery.length, "galería sin posiciones duplicadas");

  console.log(failures.length === 0 ? "Catálogo correcto." : `Fallos: ${failures.length}`);
  if (failures.length) process.exitCode = 1;
} finally {
  db.close();
}
