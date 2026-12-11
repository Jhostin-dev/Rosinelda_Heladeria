import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeRedemptionCode,
  redemptionStatusLabel,
  validRedemptionCode,
  validRedemptionKey,
} from "../lib/loyalty/model";

test("el código de solicitud de canje tiene un formato controlado", () => {
  assert.equal(validRedemptionCode("REC-ABC12345"), true);
  assert.equal(validRedemptionCode(" rec-abc12345 "), true);
  assert.equal(normalizeRedemptionCode(" rec-abc12345 "), "REC-ABC12345");
  assert.equal(validRedemptionCode("REC-"), false);
  assert.equal(validRedemptionCode("REC-ABC 12345"), false);
  assert.equal(validRedemptionCode("ABC-12345678"), false);
});

test("la confirmación del canje exige una clave idempotente", () => {
  assert.equal(validRedemptionKey("6f0c7a38-7f2d-4f59-8fa0-0f9d2a2eb75e"), true);
  assert.equal(validRedemptionKey("no-es-uuid"), false);
  assert.equal(validRedemptionKey(null), false);
});

test("los estados de canje se presentan en español", () => {
  assert.equal(redemptionStatusLabel("pending"), "Pendiente");
  assert.equal(redemptionStatusLabel("confirmed"), "Canjeada");
  assert.equal(redemptionStatusLabel("cancelled"), "Cancelada");
});
