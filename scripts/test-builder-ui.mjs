import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import "./load-env.mjs";
import { openDatabase } from "../lib/db/config.mjs";

const target = new URL(process.argv[2] ?? "http://localhost:3000");
assert(target.protocol === "https:" || ["127.0.0.1", "localhost"].includes(target.hostname), "Usa HTTPS o el servidor local.");
const db = openDatabase();
assert(db, "La prueba requiere la base de demostración de Turso Cloud.");
const screenshots = process.env.BUILDER_SCREENSHOTS_DIR;
let browser;
let step = "conectar con Turso";
const format = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });
const money = (cents) => format.format(cents / 100);

try {
  const { rows } = await db.execute(`SELECT id, price_cents FROM builder_options
    WHERE active=1 AND is_demo=1 AND id IN ('demo-copa','demo-cono','demo-vainilla','demo-chocolate','demo-fresa','demo-chispas','demo-salsa')`);
  const price = Object.fromEntries(rows.map((row) => [row.id, row.price_cents]));
  assert.equal(rows.length, 7, "Carga el seed de demostración antes de ejecutar la prueba.");
  browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined, headless: true });
  const context = await browser.newContext({ baseURL: target.origin, viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.name));

  const stage = page.locator(".builder-stage");
  const subtotal = page.locator("output[aria-label='Subtotal del helado']");
  const flavor = (name) => page.getByRole("radio", { name, exact: true });
  const topping = (name) => page.getByRole("checkbox", { name, exact: true });
  const choose = async (name, kind) => {
    const control = kind === "topping" ? topping(name) : flavor(name);
    await page.locator("label.builder-option").filter({ has: control }).click();
  };
  const assertSubtotal = async (cents) => assert.equal((await subtotal.innerText()).trim(), money(cents));
  const shot = async (file) => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, file), fullPage: true, animations: "disabled" });
  };
  const example = price["demo-copa"] + price["demo-vainilla"] + price["demo-chispas"];

  step = "preview inicial y teclado";
  await page.goto("/");
  await page.getByRole("heading", { level: 1, name: /Cada momento sabe mejor/ }).waitFor();
  await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Crea tu helado" }).click();
  await stage.locator("[data-base='cup']").waitFor({ state: "attached" });
  assert.equal(await flavor("Copa").isChecked(), true);
  assert.equal(await flavor("Vainilla").isChecked(), true);
  await assertSubtotal(price["demo-copa"] + price["demo-vainilla"]);
  await flavor("Copa").focus();
  await page.keyboard.press("ArrowRight");
  await stage.locator("[data-base='cone']").waitFor({ state: "attached" });
  assert.equal(await flavor("Cono").isChecked(), true);
  await page.keyboard.press("ArrowLeft");
  await stage.locator("[data-base='cup']").waitFor({ state: "attached" });

  step = "cambios de sabor y toppings";
  await choose("Chocolate", "flavor");
  await stage.locator("[data-scoop='chocolate']").waitFor({ state: "attached" });
  await assertSubtotal(price["demo-copa"] + price["demo-chocolate"]);
  await choose("Cono", "presentation");
  await choose("Fresa", "flavor");
  await stage.locator("[data-scoop='strawberry']").waitFor({ state: "attached" });
  await choose("Salsa de fresa", "topping");
  await stage.locator("[data-topping='strawberry-sauce']").waitFor({ state: "attached" });
  await assertSubtotal(price["demo-cono"] + price["demo-fresa"] + price["demo-salsa"]);
  await shot("constructor-cono-fresa.png");
  await choose("Salsa de fresa", "topping");
  assert.equal(await stage.locator("[data-topping='strawberry-sauce']").count(), 0);

  step = "copa de vainilla con chispas y cantidad";
  await choose("Copa", "presentation");
  await choose("Vainilla", "flavor");
  await topping("Chispas").focus();
  await page.keyboard.press("Space");
  await stage.locator("[data-topping='sprinkles']").waitFor({ state: "attached" });
  assert.equal(await topping("Chispas").isChecked(), true);
  assert.equal(example, 325);
  await assertSubtotal(example);
  await page.getByRole("button", { name: "Aumentar cantidad" }).click();
  await assertSubtotal(example * 2);
  await page.getByRole("button", { name: "Reducir cantidad" }).click();
  await assertSubtotal(example);
  await page.locator(".builder-page h1").click();
  await shot("constructor-escritorio.png");

  step = "diseño adaptable y movimiento reducido";
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Desbordamiento a " + width);
    const previewBox = await page.locator(".builder-preview").boundingBox();
    const controlsBox = await page.locator(".builder-controls").boundingBox();
    assert(previewBox && controlsBox);
    const thumbnailsFit = await page.locator(".builder-option-art").evaluateAll((tiles) => tiles.every((tile) => {
      const art = tile.querySelector("svg")?.getBoundingClientRect();
      const bounds = tile.getBoundingClientRect();
      return art && art.width > 0 && art.height > 0 && art.width <= bounds.width && art.height <= bounds.height;
    }));
    assert(thumbnailsFit, "Una miniatura excede su tarjeta a " + width);
    assert(width <= 810 ? previewBox.y < controlsBox.y : previewBox.x < controlsBox.x);
    if (width === 390) await shot("constructor-movil.png");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await stage.locator("[data-scoop='vanilla']").evaluate((node) => getComputedStyle(node).animationName), "none");

  step = "carrito real con la receta y el precio validados por el servidor";
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await page.getByRole("link", { name: "Ver carrito", exact: true }).waitFor();
  const cart = await (await context.request.get("/api/carrito")).json();
  assert.equal(cart.items.length, 1);
  const [item] = cart.items;
  assert.deepEqual({ description: item.description, quantity: item.quantity, cents: item.unitPriceInCents },
    { description: "Copa · Vainilla · Chispas", quantity: 1, cents: example });
  await page.getByRole("link", { name: "Ver carrito", exact: true }).click();
  await page.getByText("Copa · Vainilla · Chispas", { exact: true }).waitFor();
  const removed = await context.request.post("/api/carrito", { data: { action: "remove", key: item.key } });
  assert(removed.ok());
  assert.deepEqual(errors, []);
  console.log("320–1440 px, teclado, movimiento reducido, copa/cono, 3 sabores y toppings verificados.");
  console.log("Turso Cloud y carrito: Copa · Vainilla · Chispas × 1 = 325 centavos.");
} catch (error) {
  console.error("Falló la verificación en " + step + ".");
  if (error instanceof Error) console.error(error.message.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close();
  db.close();
}
