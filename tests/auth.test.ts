import assert from "node:assert/strict";
import { test } from "node:test";
import { demoCapabilities, isDemoMarker } from "../lib/auth/demo-policy";
import { destinationForRole, parseAccessRole } from "../lib/auth/access";

const isolated = "libsql://rosinelda-ops-demo-jhostin-dev.aws-sa-east-1.turso.io";

test("la demo solo se habilita con banderas explícitas y una base aislada", () => {
  assert.deepEqual(demoCapabilities({ databaseUrl: isolated, unified: "1", staff: "1" }),
    { client: true, staff: true });
  assert.deepEqual(demoCapabilities({ databaseUrl: isolated, unified: "1" }),
    { client: true, staff: false });
  assert.deepEqual(demoCapabilities({ databaseUrl: isolated, staff: "1" }),
    { client: false, staff: false });
  assert.deepEqual(demoCapabilities({
    databaseUrl: "libsql://rosinelda-smart-db-jhostin-dev.aws-sa-east-1.turso.io",
    unified: "1", staff: "1",
  }), { client: false, staff: false });
  assert.deepEqual(demoCapabilities({ databaseUrl: "not-a-url", unified: "1", staff: "1" }),
    { client: false, staff: false });
});

test("la marca de entorno demo debe existir en la base", () => {
  assert.equal(isDemoMarker("demo-isolated"), true);
  assert.equal(isDemoMarker("production"), false);
  assert.equal(isDemoMarker(null), false);
  assert.equal(isDemoMarker(""), false);
});

test("el rol de acceso se limita a las tres opciones conocidas", () => {
  assert.equal(parseAccessRole("client"), "client");
  assert.equal(parseAccessRole(["admin", "cashier"]), "admin");
  assert.equal(parseAccessRole("root"), null);
  assert.equal(parseAccessRole(undefined), null);
  assert.equal(destinationForRole("client"), "/mi-cuenta");
  assert.equal(destinationForRole("cashier"), "/caja");
  assert.equal(destinationForRole("kitchen"), "/caja/cocina");
  assert.equal(destinationForRole("admin"), "/admin");
});
