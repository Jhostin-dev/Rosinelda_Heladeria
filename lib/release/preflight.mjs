// Evaluación pura del preflight de lanzamiento.
// No realiza consultas ni conoce credenciales; recibe el resultado de solo lectura.

export function evaluateRelease(input) {
  const queryErrors = [...(input.queryErrors ?? [])];
  const blockers = [];
  const warnings = [];

  if (queryErrors.length || input.integrity == null || input.foreignKeyViolations == null) {
    return {
      status: "incomplete",
      exitCode: 2,
      blockers,
      warnings,
      queryErrors: queryErrors.length ? queryErrors : ["No se pudo verificar integridad o claves foráneas."],
    };
  }

  if ((input.missingMigrations ?? []).length) {
    blockers.push("Faltan migraciones requeridas: " + input.missingMigrations.join(", ") + ".");
  }
  if ((input.missingTables ?? []).length) {
    blockers.push("Faltan tablas requeridas: " + input.missingTables.join(", ") + ".");
  }
  if (input.integrity !== "ok") blockers.push("integrity_check no devolvió ok.");
  if (input.foreignKeyViolations !== 0) blockers.push("Hay violaciones de claves foráneas.");

  const counts = input.counts ?? {};
  const activeAccounts = Number(counts.activeStaffAccounts ?? 0);
  const activeAdmins = Number(counts.activeAdmins ?? 0);
  const activeCashiers = Number(counts.activeCashiers ?? 0);
  if (input.env?.codeLoginDisabled) {
    if (!activeAdmins) blockers.push("STAFF_CODE_LOGIN=0 exige al menos un administrador activo.");
    if (!activeCashiers) blockers.push("STAFF_CODE_LOGIN=0 exige al menos un cajero activo.");
  } else {
    if (!activeAccounts) warnings.push("No hay cuentas individuales activas; el acceso depende de los códigos legados.");
    if (!activeAdmins) warnings.push("No hay administrador individual activo.");
    if (!activeCashiers) warnings.push("No hay cajero individual activo.");
  }
  if (input.marker === "demo-isolated") {
    warnings.push("La marca demo-isolated está presente; no debe existir en la base comercial.");
  }

  const status = blockers.length ? "blocked" : warnings.length ? "warning" : "ok";
  return {
    status,
    exitCode: blockers.length ? 1 : 0,
    blockers,
    warnings,
    queryErrors: [],
  };
}
