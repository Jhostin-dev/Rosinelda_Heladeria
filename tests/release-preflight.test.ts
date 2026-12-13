import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateRelease } from "../lib/release/preflight.mjs";

const base = {
  missingMigrations: [],
  missingTables: [],
  integrity: "ok",
  foreignKeyViolations: 0,
  counts: { staffAccounts: 2, activeStaffAccounts: 2, activeAdmins: 1, activeCashiers: 1 },
  env: { codeLoginDisabled: true },
  marker: null,
  queryErrors: [],
};

test("un preflight completo y con roles mínimos aprueba", () => {
  const result = evaluateRelease(base);
  assert.equal(result.status, "ok");
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.blockers, []);
});

test("un error al consultar claves foráneas no se interpreta como cero violaciones", () => {
  const result = evaluateRelease({ ...base, foreignKeyViolations: null });
  assert.equal(result.status, "incomplete");
  assert.equal(result.exitCode, 2);
  assert.match(result.queryErrors.join(" "), /claves foráneas/);
});

test("un error de integridad o una consulta fallida detiene el preflight", () => {
  const result = evaluateRelease({ ...base, integrity: null, queryErrors: ["integrity_check"] });
  assert.equal(result.status, "incomplete");
  assert.equal(result.exitCode, 2);
  assert.deepEqual(result.queryErrors, ["integrity_check"]);
});

test("STAFF_CODE_LOGIN=0 sin cuentas activas es un bloqueo, no un aviso", () => {
  const result = evaluateRelease({
    ...base,
    counts: { staffAccounts: 0, activeStaffAccounts: 0, activeAdmins: 0, activeCashiers: 0 },
  });
  assert.equal(result.status, "blocked");
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /administrador activo/);
  assert.match(result.blockers.join(" "), /cajero activo/);
});

test("STAFF_CODE_LOGIN=0 con cuentas desactivadas bloquea el acceso", () => {
  const result = evaluateRelease({
    ...base,
    counts: { staffAccounts: 2, activeStaffAccounts: 0, activeAdmins: 0, activeCashiers: 0 },
  });
  assert.equal(result.status, "blocked");
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /administrador activo/);
});

test("STAFF_CODE_LOGIN=0 exige ambos roles mínimos", () => {
  const result = evaluateRelease({
    ...base,
    counts: { staffAccounts: 1, activeStaffAccounts: 1, activeAdmins: 1, activeCashiers: 0 },
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /cajero activo/);
});

test("sin cuentas individuales y con códigos habilitados solo hay advertencia", () => {
  const result = evaluateRelease({
    ...base,
    counts: { staffAccounts: null, activeStaffAccounts: null, activeAdmins: null, activeCashiers: null },
    env: { codeLoginDisabled: false },
  });
  assert.equal(result.status, "warning");
  assert.equal(result.exitCode, 0);
  assert.match(result.warnings.join(" "), /códigos legados/);
});

test("migraciones o tablas ausentes bloquean el lanzamiento", () => {
  const result = evaluateRelease({
    ...base,
    missingMigrations: ["019_staff_accounts.sql"],
    missingTables: ["staff_accounts"],
  });
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /019_staff_accounts/);
  assert.match(result.blockers.join(" "), /staff_accounts/);
});

test("integridad distinta de ok no pasa", () => {
  const result = evaluateRelease({ ...base, integrity: "corrupt" });
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /integrity_check/);
});

test("violaciones de claves foráneas confirmadas bloquean con código 1", () => {
  const result = evaluateRelease({ ...base, foreignKeyViolations: 2 });
  assert.equal(result.status, "blocked");
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /claves foráneas/);
});

test("el déficit de migraciones esperado sigue siendo un bloqueo confirmado", () => {
  const result = evaluateRelease({
    ...base,
    counts: { staffAccounts: null, activeStaffAccounts: null, activeAdmins: null, activeCashiers: null },
    env: { codeLoginDisabled: false },
    missingMigrations: ["016_operations_v2.sql", "017_staff_sessions.sql", "018_category_admin.sql", "019_staff_accounts.sql", "020_demo_environment.sql"],
    missingTables: ["staff_sessions", "staff_accounts", "staff_account_audit", "environment_markers", "inventory_writeoffs", "inventory_transfers", "admin_category_changes"],
  });
  assert.equal(result.status, "blocked");
  assert.equal(result.exitCode, 1);
  assert.match(result.blockers.join(" "), /016_operations_v2/);
});
