import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

// Verificación del catálogo oficial corregido (solo lectura, idempotente).
// Comprueba categorías correctas, ausencia del demo en público, imágenes
// completas y precios pendientes.

const db = openDatabase();
if (!db) throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.");

const failures = [];
function check(condition, message) {
  if (condition) console.log("  ✔ " + message);
  else { console.log("  ✘ " + message); failures.push(message); }
}

try {
  const products = (await db.execute("SELECT id, name, category_id, price_cents, active, purchasable, is_demo, featured FROM products ORDER BY id")).rows;
  const expected = {
    "copa-rosinelda": "copas", "copa-tropical": "copas", "copa-amor": "copas",
    "copa-mix": "copas", "copa-payaso": "copas", "copa-frisky": "copas",
    "banana-split": "especialidades", "fresas-con-crema": "especialidades",
    "duraznos-con-crema": "especialidades", "ensalada-de-frutas": "especialidades",
    "frozen-de-sabores": "frozen-granizados", "granizados-de-sabores": "frozen-granizados",
    "granizado-natural": "frozen-granizados",
    "helados-de-palo": "helados",
    "sanduches": "sanduches",
    "crepes": "waffles-crepes", "waffles": "waffles-crepes",
    "desayuno": "desayunos",
    "afogato": "cafe-bebidas", "late-frio": "cafe-bebidas", "mocaccino": "cafe-bebidas",
  };
  const official = products.filter((p) => p.is_demo === 0 && Object.hasOwn(expected, p.id));
  const demo = products.filter((p) => p.is_demo === 1);
  const byId = Object.fromEntries(official.map((p) => [p.id, p]));

  console.log("Productos");
  check(official.length === 21, `21 productos oficiales (hay ${official.length})`);
  check(new Set(official.map((p) => p.id)).size === official.length, "identificadores oficiales únicos");
  check(official.every((p) => p.price_cents === 0 && p.purchasable === 0), "precio pendiente en todos (price=0, purchasable=0)");
  check(official.every((p) => p.active === 1), "todos visibles (active=1)");

  console.log("Categorías correctas");
  let badCategory = 0;
  for (const [id, cat] of Object.entries(expected)) {
    if (!byId[id] || byId[id].category_id !== cat) { badCategory++; console.log(`    ✘ ${id} → ${byId[id]?.category_id} (esperado ${cat})`); }
  }
  check(badCategory === 0, "sanduches, desayunos, crepes/waffles y café fuera de «Helados»");

  const categories = (await db.execute("SELECT id, name, active FROM categories ORDER BY id")).rows;
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
  const expectedCats = ["copas", "especialidades", "frozen-granizados", "helados", "sanduches", "waffles-crepes", "desayunos", "cafe-bebidas"];
  check(expectedCats.every((id) => catById[id] && catById[id].active === 1), "8 categorías oficiales activas");
  check(["crepes-waffles", "cafe"].every((id) => !catById[id] || catById[id].active === 0), "categorías legadas desactivadas (no borradas)");

  console.log("Sin demo en público");
  check(demo.some((p) => p.id === "demo-copa-rosinelda"), "la copa del seed sigue marcada como interna (is_demo=1)");
  const publicProducts = (await db.execute(
    "SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id AND c.active = 1 WHERE p.active = 1 AND p.is_demo = 0")).rows;
  const publicIds = new Set(publicProducts.map((p) => p.id));
  check(Object.keys(expected).every((id) => publicIds.has(id)), "los 21 productos oficiales están en la consulta pública");
  check(demo.every((p) => !publicIds.has(p.id)), `consulta pública excluye los ${demo.length} productos de demostración`);

  console.log("Imágenes completas");
  const images = (await db.execute("SELECT product_id FROM product_images")).rows;
  const withImage = new Set(images.map((r) => r.product_id));
  const missing = official.filter((p) => !withImage.has(p.id)).map((p) => p.id);
  check(missing.length === 0, `todas las cards tienen imagen (faltan: ${missing.join(", ") || "ninguna"})`);

  const featured = official.filter((p) => p.featured === 1).map((p) => p.id);
  check(featured.length >= 1 && featured.includes("copa-rosinelda"), `destacados para la landing: ${featured.join(", ")}`);

  console.log(failures.length === 0 ? "Catálogo correcto." : `Fallos: ${failures.length}`);
  if (failures.length) process.exitCode = 1;
} finally {
  db.close();
}
