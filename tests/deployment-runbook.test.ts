import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const runbook = readFileSync(new URL("../docs/release/deployment-runbook.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const blocks: string[] = [...runbook.matchAll(/```powershell\n([\s\S]*?)```/g)].map((match) => match[1]);
const preflightBlock = blocks.find((block: string) => block.includes("$preflight = $LASTEXITCODE")) ?? "";
const postflightBlock = blocks.find((block: string) => block.includes("$postflight = $LASTEXITCODE")) ?? "";
const migrationBlock = blocks.find((block: string) => block.includes("npm.cmd run db:migrate")) ?? "";

const migrates = (block: string) => /^\s*npm\.cmd\s+run\s+db:migrate\b/m.test(block);
const preflights = (block: string) => /^\s*npm\.cmd\s+run\s+release:check\b/m.test(block);

test("el runbook no ejecuta migración en el mismo bloque que el preflight", () => {
  assert.notEqual(preflightBlock, "", "Debe existir un bloque de preflight con barrera.");
  assert.notEqual(postflightBlock, "", "Debe existir un bloque de verificación posterior.");
  assert.notEqual(migrationBlock, "", "Debe existir un bloque de migración.");
  assert.equal(migrates(preflightBlock), false, "El preflight no debe ejecutar db:migrate.");
  assert.equal(migrates(postflightBlock), false, "La verificación posterior no debe migrar.");
  assert.equal(preflights(migrationBlock), false, "La migración no debe ejecutar el preflight.");
  for (const block of blocks) {
    assert.equal(
      migrates(block) && preflights(block),
      false,
      "Ningún bloque puede ejecutar el preflight y db:migrate a la vez.",
    );
  }
});

test("el preflight captura el código inmediatamente y lo interpreta antes de seguir", () => {
  assert.match(preflightBlock, /\$preflight\s*=\s*\$LASTEXITCODE/);
  assert.match(preflightBlock, /switch\s*\(\$preflight\)/);
  assert.match(preflightBlock, /2\s*\{\s*Write-Error/);
  assert.match(preflightBlock, /1\s*\{\s*Write-Warning/);
  assert.match(preflightBlock, /No ejecutar db:migrate/);
  assert.match(preflightBlock, /Fin de la etapa A/);
});

test("la barrera manual aparece entre el preflight y la migración", () => {
  const a = runbook.indexOf("### 3A.");
  const b = runbook.indexOf("### 3B.");
  const c = runbook.indexOf("### 3C.");
  const d = runbook.indexOf("### 3D.");
  assert(a >= 0 && b > a && c > b && d > c, "Las etapas deben estar en orden 3A, 3B, 3C, 3D.");
  assert.match(runbook.slice(b, c), /checklist/i);
  assert.match(runbook.slice(b, c), /respaldo verificado/i);
  assert.match(runbook.slice(b, c), /Base de Production confirmada exactamente en Vercel/i);
  assert.match(runbook.slice(b, c), /autorización escrita del propietario/i);
});

test("el runbook documenta 0, 1 y 2 sin convertir cualquier 1 en autorización", () => {
  assert.match(runbook, /\|\s*0\s*\|/);
  assert.match(runbook, /\|\s*1\s*\|/);
  assert.match(runbook, /\|\s*2\s*\|/);
  assert.match(runbook, /Un código 1 por sí solo no autoriza la migración\./);
  assert.match(runbook, /Integridad distinta de `ok`/);
  assert.match(runbook, /foreignKeyViolations > 0/);
  assert.match(runbook, /código 2 detiene siempre/i);
  assert.match(runbook, /migraciones 016–020 ausentes y sus tablas dependientes/);
});
