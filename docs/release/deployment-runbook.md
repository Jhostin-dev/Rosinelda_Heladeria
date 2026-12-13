# Runbook de despliegue y migraciones

> Este runbook distingue **lectura** de **escritura**. Nada de la sección de migración o aprovisionamiento fue ejecutado en producción durante esta entrega.

## 0. Preflight de solo lectura

Con las variables de la base autorizada en el entorno del operador:

```powershell
npm.cmd run release:check
```

El script solo ejecuta `SELECT`, `PRAGMA integrity_check` y `PRAGMA foreign_key_check`. Devuelve `0` si la comprobación es completa y sin bloqueos, `1` si hay un bloqueo confirmado (migraciones/tablas, integridad distinta de `ok`, FK violadas o roles mínimos) y `2` si la comprobación no pudo completarse por error de consulta o conexión. Usa las variables del proceso: para auditar Production, ejecútalo con las variables de Production; para una copia, con las de la copia.

Comprobar también:

```powershell
npm.cmd run check:client-secrets
npm.cmd run env:check
```

Y en producción, sin escrituras:

```text
GET /                    → 200
GET /iniciar-sesion      → 200
GET /catalogo            → 200
GET /constructor         → 200
GET /caja                → 200
GET /mi-cuenta           → 307 a /iniciar-sesion sin sesión
GET /api/caja            → 401 sin sesión
GET /api/admin/dashboard → 401 sin sesión
```

## 1. Respaldo verificable

**Acción de lectura sobre producción + escritura local.**

```powershell
turso db export rosinelda-smart-db --output-file rosinelda-prod-backup.db
Get-FileHash rosinelda-prod-backup.db -Algorithm SHA256
```

Evidencia de la revisión de esta entrega: export del 12/12/2026, integridad SQLite `ok`, 61 tablas, 15 migraciones, SHA-256 `2822268DE51981658A0C925B6753BAA4975009FD4042D24341EC8426E61C7890`. El archivo se eliminó del entorno después de la verificación; no se versionó.

Reglas de tratamiento:

- Guardar el respaldo en un almacenamiento privado, cifrado o con control de acceso, fuera del repositorio. Nunca publicarlo en GitHub, artefactos públicos, capturas o logs.
- El respaldo **es material sensible**: puede contener datos de clientes, correos, códigos de membresía, hashes de contraseñas, hashes de tokens de sesión, registros de sesiones, historial comercial, pedidos, movimientos de inventario y auditoría. No es un archivo público ni un sustituto de un secreto.
- Limitar el acceso a las personas responsables de la migración y registrar quién lo descarga.
- Definir retención: conservar solo durante la ventana de migración y el periodo de recuperación acordado; después eliminarlo de forma segura de todos los equipos y almacenamiento temporal.
- No incluirlo en commits, backups de escritorio sincronizados sin control, chats, correo no cifrado ni servicios de terceros no autorizados.
- No ejecutar `export` y `migrate` simultáneamente.
- Verificar `PRAGMA integrity_check` localmente antes de usarlo.
- Probar la restauración en una base aislada, nunca sobre producción.
- Si el respaldo o su verificación fallan, detener la migración.

## 2. Ensayo de migraciones en copia aislada

**Solo lectura sobre producción; escritura sobre copia local/aislada.**

La revisión aplicó `016`–`020` sobre una copia exportada de producción:

- Productos antes/después: 22 → 22.
- Pedidos: 148 → 148.
- Movimientos: 671 → 671.
- Personal: 2 → 2.
- `PRAGMA foreign_key_check`: 0.
- `PRAGMA integrity_check`: `ok`.
- Se crearon `staff_sessions`, `staff_accounts`, `staff_account_audit`, `environment_markers`, `inventory_writeoffs`, `inventory_transfers` y `admin_category_changes`.

Esto demuestra compatibilidad aditiva con los datos existentes, no que la migración esté aplicada en producción.

## 3. Aplicar migraciones comerciales

**Acción de escritura. Requiere autorización explícita del propietario.**

La comprobación y la migración están en **etapas separadas**. Un código 1 de `release:check` no autoriza por sí solo la migración.

### 3A. Preflight de solo lectura

Ejecutar en una terminal dedicada. No ejecutar `db:migrate` en esta etapa.

| Código | Significado |
| --- | --- |
| 0 | Comprobación completa sin bloqueos |
| 1 | Bloqueo confirmado; requiere inspección manual |
| 2 | Comprobación incompleta por error de consulta/conexión; detener siempre |

```powershell
# Etapa A: SOLO LECTURA. No hay migración en este bloque.
npm.cmd run release:check
$preflight = $LASTEXITCODE
switch ($preflight) {
  0 { Write-Host "Sin bloqueos. Revisar el checklist de la etapa B." }
  1 { Write-Warning "Bloqueo confirmado. Detener. Guardar la salida y revisar el diagnóstico." }
  2 { Write-Error "Comprobación incompleta. Detener siempre." }
}
Write-Host "Fin de la etapa A. No ejecutar db:migrate desde esta terminal."
```

Registrar el código y el JSON completo. **No continuar en la misma terminal.**

### 3B. Barrera manual de autorización

Antes de cualquier escritura, completar y firmar/registrar este checklist:

1. Respaldo verificado y restauración ensayada en copia aislada.
2. Base de Production confirmada exactamente en Vercel.
3. La única causa del código 1 son las migraciones 016–020 ausentes y sus tablas dependientes.
4. `integrity_check` es exactamente `ok`; `foreignKeyViolations` es exactamente `0`.
5. No hay errores de consulta/conexión ni un resultado `incomplete`.
6. Ventana de mantenimiento, responsable y autorización escrita del propietario.
7. Plan de aprovisionamiento privado de administrador y cajero listo.
8. Plan de recuperación probado y responsable disponible.

Reglas:

- **Un código 1 por sí solo no autoriza la migración.** Solo pasa si el diagnóstico confirma que los únicos bloqueos son las migraciones previstas 016–020 y sus tablas dependientes.
- Integridad distinta de `ok`, `foreignKeyViolations > 0` o cualquier bloqueo no esperado **detienen** la operación aunque el código sea 1.
- Un código 2 detiene siempre.
- Si la base de Vercel no está confirmada, no ejecutar.

### 3C. Migración, en una sesión separada

Solo después del checklist firmado y la autorización:

```powershell
# Etapa C: ESCRITURA. Sesión distinta, solo tras la barrera manual.
npm.cmd run db:migrate
$migration = $LASTEXITCODE
if ($migration -ne 0) {
  Write-Error "La migración falló. Detener. No borrar tablas ni registros. Usar respaldo o forward-fix revisado."
}
```

El migrador aplica únicamente migraciones ausentes y registra cada nombre. Las migraciones son aditivas; no hay rollback automático. Si falla una migración, detenerse y usar el respaldo/forward-fix según el error; no borrar tablas ni registros manualmente.

### 3D. Verificación posterior de solo lectura

```powershell
# Etapa D: SOLO LECTURA.
npm.cmd run release:check
$postflight = $LASTEXITCODE
switch ($postflight) {
  0 { Write-Host "Comprobación sin bloqueos para la configuración actual; revisar las advertencias y verificar las cuentas activas antes de habilitar el acceso individual" }
  1 { Write-Warning "Bloqueo confirmado; revisar cuentas/roles o el detalle." }
  2 { Write-Error "Verificación incompleta; detener y revisar." }
}
```

Un código 1 después de migrar puede corresponder a cuentas aún no aprovisionadas; sigue siendo un bloqueo y no se debe desactivar `STAFF_CODE_LOGIN` hasta completar las cuentas y verificar el acceso.

## 4. Aprovisionar cuentas iniciales

**Acción de escritura. Requiere autorización y credenciales privadas.**

El propietario define las contraseñas en un canal privado y las carga solo en el entorno del operador. No se guardan en el repositorio ni se imprimen.

```powershell
$env:PROVISION_CONFIRM="rosinelda-staff"
$env:PROVISION_BOOTSTRAP="1"
$env:STAFF_EMAIL="<correo privado>"
$env:STAFF_USERNAME="<usuario privado>"
$env:STAFF_NAME="<nombre>"
$env:STAFF_PASSWORD="<contraseña privada 12+>"
$env:STAFF_ROLE="admin"
$env:STAFF_ORGANIZATION_ID="<organización comercial>"
npm.cmd run provision:staff

$env:PROVISION_BOOTSTRAP="0"
$env:PROVISION_ACTOR_EMAIL="<correo del administrador>"
$env:STAFF_EMAIL="<correo cajero>"
$env:STAFF_USERNAME="<usuario cajero>"
$env:STAFF_NAME="<nombre cajero>"
$env:STAFF_PASSWORD="<contraseña privada 12+>"
$env:STAFF_ROLE="cashier"
$env:STAFF_BRANCH_IDS="<ids de sucursal>"
npm.cmd run provision:staff

$env:STAFF_EMAIL="<correo cocina>"
$env:STAFF_USERNAME="<usuario cocina>"
$env:STAFF_NAME="<nombre cocina>"
$env:STAFF_PASSWORD="<contraseña privada 12+>"
$env:STAFF_ROLE="kitchen"
$env:STAFF_BRANCH_IDS="<ids de sucursal>"
npm.cmd run provision:staff
```

No usar `PROVISION_DEMO_ISOLATION=1` en producción.

La migración `021_kitchen_role.sql` añade `staff_users.job_role='kitchen'` sin reconstruir la tabla. El rol efectivo se resuelve en el servidor con `COALESCE(job_role, role)` y las cuentas de cocina también requieren sucursal.

Verificar:

- Login de administrador → `/admin`.
- Login de cajero → `/caja`.
- Login de cocina → `/caja/cocina`.
- Cajero no accede a `/admin` ni gestiona caja; cocina no accede a caja, turnos, recompensas ni administración.
- Sucursal autorizada correcta.
- Logout y cambio de contraseña.
- Recuperación mediante un segundo administrador.

Los turnos los abre un administrador para un cajero concreto y los cierra/conciliará administración. El cajero solo consulta su turno; una venta de caja exige turno abierto.

## 5. Retirar códigos heredados

**Acción de escritura de configuración. Requiere autorización.**

Solo después de verificar las cuentas:

```text
STAFF_CODE_LOGIN=0
```

Desplegar el cambio de variable. No borrar `POS_ADMIN_CODE`/`POS_CASHIER_CODE` hasta confirmar que no hay dependencias operativas; dejarlos configurados pero deshabilitados permite una recuperación controlada.

## 6. Blob

**Acción de configuración.** Requiere `BLOB_READ_WRITE_TOKEN` en el entorno servidor y un almacén público autorizado. No usar variables `NEXT_PUBLIC_`.

Prueba en Preview aislada: producto ficticio → subir JPEG/PNG/WebP ≤ 3 MiB → guardar → catálogo → reemplazar imagen → recargar. Si no hay token, la UI debe seguir permitiendo la galería incluida; no afirmar que Blob funciona.

## 7. Despliegue de código

**Acción de despliegue. Requiere autorización.**

Orden recomendado:

1. Migraciones.
2. Cuentas.
3. Variables de entorno.
4. Deploy del código de `main`.
5. Humo de solo lectura y login de prueba.
6. Retirar códigos legados cuando proceda.

## 8. Recuperación

- Error de migración: detener, conservar logs, restaurar respaldo o aplicar forward-fix revisado.
- Error de login: revisar `schema_migrations`, `staff_accounts`, `staff_sessions`, cookies y organización; no desactivar códigos legados.
- Error de datos: no editar filas comerciales sin autorización; restaurar copia en un entorno aislado para analizar.
- Blob caído: desactivar la carga nueva, conservar URLs existentes y usar galería local.
- No hay rollback automático de migraciones.

## 9. Evidencia de esta entrega

- Migraciones 016–020 ensayadas sobre copia real: OK.
- Producción no fue migrada.
- Cuentas comerciales no fueron creadas.
- `STAFF_CODE_LOGIN` no fue modificado en producción.
- La base comercial sigue en 15 migraciones y el login unificado de personal queda pendiente hasta la ventana autorizada.
