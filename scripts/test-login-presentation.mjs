import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3956");
assert(["127.0.0.1", "localhost"].includes(base.hostname), "Prueba de presentación local.");
const browser = await chromium.launch({ channel: process.env.POS_BROWSER_CHANNEL || undefined });
const output = process.env.LOGIN_SCREENSHOTS_DIR;

try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  if (output) await mkdir(output, { recursive: true });
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(new URL("/iniciar-sesion", base).href, { waitUntil: "networkidle" });
    const form = page.locator(".unified-login-panel form");
    const identifier = form.getByLabel("Correo electrónico o usuario");
    assert.equal(await page.locator("main").count(), 1);
    assert.equal(await form.locator("select, input[type=radio]").count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await form.evaluate(node => getComputedStyle(node.closest(".unified-login-panel")).animationName), "none");
    assert(await page.locator("img").evaluateAll(images => images.every(i => !i.complete || i.naturalWidth > 0)));
    if (width <= 390) assert((await identifier.boundingBox()).y < 500);
    if (output) await page.screenshot({ path: join(output, "login-completo-" + width + ".png"), fullPage: true,
      style: "nextjs-portal{display:none!important}" });
  }

  await page.setViewportSize({ width: 390, height: 900 });
  const user = page.getByLabel("Correo electrónico o usuario");
  const password = page.getByLabel("Contraseña", { exact: true });
  await user.focus();
  await page.keyboard.press("Tab");
  assert(await password.evaluate(node => node === document.activeElement));
  await page.keyboard.press("Tab");
  const toggle = page.getByRole("button", { name: "Mostrar contraseña" });
  assert((await toggle.boundingBox()).height >= 44);
  assert(await toggle.evaluate(node => node === document.activeElement));
  await page.keyboard.press("Enter");
  assert.equal(await password.getAttribute("type"), "text");
  await page.keyboard.press("Enter");
  assert.equal(await password.getAttribute("type"), "password");

  let releaseResponse;
  const delayed = new Promise(resolve => { releaseResponse = resolve; });
  await page.route("**/api/auth/login", async route => {
    await delayed;
    await route.fulfill({ status: 401, json: { error: "Credenciales incorrectas." } });
  });
  await user.fill("usuario-de-prueba");
  await password.fill("valor-ficticio");
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await page.getByRole("button", { name: "Iniciando sesión…" }).waitFor();
  assert(await page.getByRole("button", { name: "Iniciando sesión…" }).isDisabled());
  releaseResponse();
  const loginError = page.locator(".unified-login-panel").getByRole("alert");
  await loginError.waitFor();
  assert.equal(await loginError.innerText(), "Credenciales incorrectas.");
  assert.equal(await page.locator(".unified-demo [role=alert]").count(), 0);

  const missing = await page.goto(new URL("/pedido/PED-NODATA", base).href);
  assert.equal(missing.status(), 404);
  assert.equal(await page.locator("main").count(), 1);
  await page.getByRole("link", { name: "Volver al inicio", exact: true }).waitFor();
  if (output) await page.screenshot({ path: join(output, "pedido-no-encontrado-390.png") });
  console.log("Acceso: 6 anchos, teclado, movimiento reducido, carga, error y recuperación 404 verificados.");
} finally {
  await browser.close();
}

