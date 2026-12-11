import assert from "node:assert/strict";
import test from "node:test";
import {
  formatDate,
  loyaltyProgress,
  nameProblem,
  normalizeEmail,
  normalizeMembershipCode,
  orderPointsLabel,
  orderStatusLabel,
  passwordProblem,
  safeNextPath,
  validEmail,
  validMembershipCode,
} from "../lib/customers/model";
import { hashPassword, verifyPassword } from "../lib/customers/password";

test("el correo se normaliza y se valida antes de crear una cuenta", () => {
  assert.equal(normalizeEmail("  Cliente@Demo.Rosinelda "), "cliente@demo.rosinelda");
  assert.equal(validEmail("cliente@demo.rosinelda"), true);
  assert.equal(validEmail("cliente@demo"), false);
  assert.equal(validEmail("cliente demo@rosinelda.com"), false);
  assert.equal(validEmail("a".repeat(250) + "@demo.com"), false);
});

test("la contraseña exige longitud, letra y número", () => {
  assert.equal(passwordProblem("Rosinelda2026!"), null);
  assert.match(passwordProblem("corta1") ?? "", /al menos 8/);
  assert.match(passwordProblem("sololetras") ?? "", /número/);
  assert.match(passwordProblem("12345678") ?? "", /letra/);
});

test("el nombre y el código de membresía respetan el contrato del club", () => {
  assert.equal(nameProblem("Ana Pérez"), null);
  assert.match(nameProblem(" ") ?? "", /nombre/);
  assert.match(nameProblem("x".repeat(81)) ?? "", /80/);
  assert.equal(normalizeMembershipCode(" ros-abc123 "), "ROS-ABC123");
  assert.equal(validMembershipCode("ros-abc123"), true);
  assert.equal(validMembershipCode("DEMO-CLIENTE"), true);
  assert.equal(validMembershipCode("ROS-"), false);
  assert.equal(validMembershipCode("codigo con espacio"), false);
});

test("las redirecciones de acceso solo aceptan rutas internas", () => {
  assert.equal(safeNextPath("/carrito"), "/carrito");
  assert.equal(safeNextPath(["/mis-pedidos"]), "/mis-pedidos");
  assert.equal(safeNextPath("//evil.example"), "/mi-cuenta");
  assert.equal(safeNextPath("https://evil.example"), "/mi-cuenta");
  assert.equal(safeNextPath("/\\evil.example"), "/mi-cuenta");
  assert.equal(safeNextPath("javascript:alert(1)"), "/mi-cuenta");
});

test("diez sellos generan una recompensa y el saldo nunca es negativo", () => {
  assert.deepEqual(loyaltyProgress(0), { stamps: 0, freeRewards: 0 });
  assert.deepEqual(loyaltyProgress(3), { stamps: 3, freeRewards: 0 });
  assert.deepEqual(loyaltyProgress(10), { stamps: 0, freeRewards: 1 });
  assert.deepEqual(loyaltyProgress(13.9), { stamps: 3, freeRewards: 1 });
  assert.deepEqual(loyaltyProgress(-5), { stamps: 0, freeRewards: 0 });
  assert.equal(orderStatusLabel("paid"), "Pagada");
  assert.equal(orderStatusLabel("void"), "Anulada");
  assert.equal(orderPointsLabel(1), "+1 sello");
  assert.equal(orderPointsLabel(0), "Sin sellos");
});

test("las fechas de Turso se presentan en la zona de Ibarra", () => {
  const formatted = formatDate("2026-12-11 15:00:00");
  assert.match(formatted, /2026/);
  assert.match(formatted, /10:00/);
  assert.equal(formatDate("no es una fecha"), "no es una fecha");
});

test("scrypt almacena una sal y verifica la contraseña sin guardarla en claro", async () => {
  const stored = await hashPassword("Rosinelda2026!");
  assert.match(stored, /^scrypt\$16384\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  assert.equal(stored.includes("Rosinelda2026!"), false);
  assert.equal(await verifyPassword("Rosinelda2026!", stored), true);
  assert.equal(await verifyPassword("Rosinelda2027!", stored), false);
  assert.equal(await verifyPassword("Rosinelda2026!", "formato-invalido"), false);
});
