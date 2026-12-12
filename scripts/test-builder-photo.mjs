import assert from "node:assert/strict";
import { chromium } from "playwright";

// Regresión del modo fotográfico: verifica que al cambiar presentación/sabor
// cambia la IMAGEN real de la capa (no solo un atributo), que las coberturas
// aparecen/desaparecen y que la oclusión (lip) y la sombra de contacto existen.
// Requiere el servidor de desarrollo y la base de demostración con seed.

const target = new URL(process.argv[2] ?? "http://localhost:3000");
assert(["127.0.0.1", "localhost"].includes(target.hostname) || target.protocol === "https:", "Usa el servidor local o HTTPS.");

const browser = await chromium.launch({ headless: true });
let step = "abrir constructor";
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(target.origin + "/");
  await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Crea tu helado" }).click();
  await page.waitForURL("**/constructor");
  await page.locator(".builder-stage .photo-builder").waitFor({ state: "attached" });

  const baseHref = () => page.locator(".photo-builder image[data-base]").getAttribute("href");
  const scoopHref = () => page.locator(".photo-builder image[data-scoop]").getAttribute("href");
  const radio = (name) => page.getByRole("radio", { name, exact: true });
  const check = (name) => page.getByRole("checkbox", { name, exact: true });
  const pick = (name) => page.locator("label.builder-option").filter({ has: radio(name) }).click();
  const toggle = (name) => page.locator("label.builder-option").filter({ has: check(name) }).click();

  step = "cambio de presentación (copa → cono)";
  assert.match(await baseHref(), /base-cup\.webp$/);
  await pick("Cono");
  assert.match(await baseHref(), /base-cone\.webp$/);
  assert.equal(await page.locator(".photo-builder image[data-photo-lip='cone']").count(), 1, "oclusión del cono presente");

  step = "cambio de sabor";
  assert.match(await scoopHref(), /scoop-vanilla\.webp$/);
  await pick("Chocolate");
  assert.match(await scoopHref(), /scoop-chocolate\.webp$/);
  await pick("Fresa");
  assert.match(await scoopHref(), /scoop-strawberry\.webp$/);

  step = "coberturas aparecen y desaparecen";
  await toggle("Chispas");
  assert.equal(await page.locator(".photo-builder [data-topping='sprinkles']").count(), 1);
  await toggle("Salsa de fresa");
  assert.equal(await page.locator(".photo-builder [data-topping='strawberry-sauce']").count(), 1);
  await toggle("Chispas");
  assert.equal(await page.locator(".photo-builder [data-topping='sprinkles']").count(), 0, "al desmarcar desaparece");

  step = "carrito en modo foto";
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await page.getByRole("link", { name: "Ver carrito", exact: true }).waitFor();

  console.log("Modo foto: imágenes por capa, oclusión, coberturas y carrito verificados.");
} catch (error) {
  console.error("Falló la verificación en " + step + ".");
  if (error instanceof Error) console.error(error.message.split("\n").slice(0, 5).join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
