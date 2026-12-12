import assert from "node:assert/strict";
import test from "node:test";
import { validIdentity } from "../lib/customers/identity-format";

test("valida longitud, dígito verificador y aislamiento del formato sintético", () => {
  assert.equal(validIdentity("0000000018", true), true);
  assert.equal(validIdentity("0000000018"), false);
  assert.equal(validIdentity("0000000019", true), false);
  assert.equal(validIdentity("000000018", true), false);
  assert.equal(validIdentity("00000A0018", true), false);
});
