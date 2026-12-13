import "./load-env.mjs";
import assert from "node:assert/strict";

const credentialsByRole = {
  admin: ["DEMO_ADMIN_EMAIL", "DEMO_ADMIN_PASSWORD"],
  cashier: ["DEMO_CASHIER_EMAIL", "DEMO_CASHIER_PASSWORD"],
  kitchen: ["DEMO_KITCHEN_EMAIL", "DEMO_KITCHEN_PASSWORD"],
};

export function staffCredentials(role) {
  const keys = credentialsByRole[role];
  assert(keys, "Rol de personal inválido para la prueba.");
  const email = process.env[keys[0]]?.trim();
  const password = process.env[keys[1]];
  assert(email && password, "Configura " + keys.join(" y ") + " para la cuenta demo de " + role + ".");
  return { email, password };
}

export async function loginStaffRequest(context, role) {
  const credentials = staffCredentials(role);
  const response = await context.request.post("/api/auth/login", {
    data: { identifier: credentials.email, password: credentials.password },
  });
  const data = await response.json().catch(() => ({}));
  assert.equal(response.status(), 200, "El acceso unificado de " + role + " debe responder 200.");
  assert.equal(data.role, role, "El destino debe corresponder al rol " + role + ".");
  return data;
}

export async function loginStaffPage(page, role, expectedPath) {
  const credentials = staffCredentials(role);
  await page.goto("/iniciar-sesion");
  await page.getByLabel("Correo electrónico o usuario").fill(credentials.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await page.waitForURL((url) => url.pathname === expectedPath);
}
