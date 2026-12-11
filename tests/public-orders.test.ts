import assert from "node:assert/strict";
import test from "node:test";
import {
  deliveryNoteProblem,
  fulfillmentLabel,
  guestEmailProblem,
  guestNameProblem,
  normalizePublicOrderCode,
  publicStatusLabel,
  validFulfillment,
  validPaymentMethod,
  validPublicOrderCode,
  validPublicOrderKey,
} from "../lib/public-orders/model";

test("el código de pedido público tiene un formato controlado", () => {
  assert.equal(validPublicOrderCode("PED-ABC12345"), true);
  assert.equal(validPublicOrderCode(" ped-abc12345 "), true);
  assert.equal(normalizePublicOrderCode(" ped-abc12345 "), "PED-ABC12345");
  assert.equal(validPublicOrderCode("PED-"), false);
  assert.equal(validPublicOrderCode("PED-ABC 12345"), false);
  assert.equal(validPublicOrderKey("6f0c7a38-7f2d-4f59-8fa0-0f9d2a2eb75e"), true);
  assert.equal(validPublicOrderKey("no-es-uuid"), false);
});

test("las opciones de entrega y pago se limitan a las permitidas", () => {
  assert.equal(validFulfillment("pickup"), true);
  assert.equal(validFulfillment("delivery"), true);
  assert.equal(validFulfillment("envio"), false);
  assert.equal(validPaymentMethod("card"), true);
  assert.equal(validPaymentMethod("cash"), true);
  assert.equal(validPaymentMethod("transfer"), false);
  assert.equal(fulfillmentLabel("pickup"), "Retiro en local");
  assert.equal(fulfillmentLabel("delivery"), "Entrega a domicilio");
});

test("el invitado debe identificarse con datos ficticios válidos", () => {
  assert.equal(guestNameProblem("Cliente Invitado"), null);
  assert.match(guestNameProblem(" ") ?? "", /nombre/);
  assert.match(guestNameProblem("x".repeat(81)) ?? "", /80/);
  assert.equal(guestEmailProblem(""), null);
  assert.equal(guestEmailProblem("invitado@demo.com"), null);
  assert.match(guestEmailProblem("invitado@demo") ?? "", /correo/);
});

test("la entrega a domicilio exige una referencia suficiente", () => {
  assert.equal(deliveryNoteProblem("pickup", ""), null);
  assert.match(deliveryNoteProblem("delivery", "casa") ?? "", /8 caracteres/);
  assert.equal(deliveryNoteProblem("delivery", "Av. Ficticia 123, casa azul"), null);
});

test("los estados públicos se presentan en español", () => {
  assert.equal(publicStatusLabel("pending"), "Pendiente de confirmación");
  assert.equal(publicStatusLabel("confirmed"), "Confirmado");
  assert.equal(publicStatusLabel("preparing"), "En preparación");
  assert.equal(publicStatusLabel("ready"), "Listo para retirar");
  assert.equal(publicStatusLabel("delivered"), "Entregado");
  assert.equal(publicStatusLabel("cancelled"), "Cancelado");
});
