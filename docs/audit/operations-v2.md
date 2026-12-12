# Auditoría funcional de operaciones v2

Base: `origin/main` en `509e0ae` (PR #27 y diseño v2 del PR #29). Rama de trabajo: `feat/rosinelda-operations-v2`. Los documentos previos `full-system-audit.md`, `functional-master-audit.md`, `findings.md` y `pr-integration-plan.md` se conservan como antecedente; esta revisión valida solo los puntos afectados por la integración y el código actualizado. La interfaz administrativa de main se conserva y se amplió con los nuevos indicadores.

## Estado del PR #28

- `fix/migration-reconciliation` estaba basado en `integration/rosinelda-unified`, que ya fue fusionada en `main`. El diff frente a `main` era exactamente el commit de reconciliación, sin commits ajenos.
- El PR #28 se reorientó a `main` con `gh pr edit 28 --base main`; no se duplicaron commits ni se fusionó a producción.
- `npm run test:migrations` pasó 7/7 escenarios: base limpia, historial antiguo, nombres nuevos, migración interrumpida, esquema incompatible, idempotencia y separación correcta de sentencias con `;` dentro de comentarios.
- La reconciliación no usa tolerancia global de errores SQL: cada migración renombrada declara comprobaciones de columnas, tablas, índices y vistas. Si la estructura está parcial, falla con detalle.
- Vercel del PR #28 está aprobado. La rama de trabajo incorpora el mismo commit mediante merge, sin reescribirlo.

## Matriz funcional

| Funcionalidad | Estado | Riesgo | Prueba existente | Dependencia | Prioridad |
| --- | --- | --- | --- | --- | --- |
| Migraciones y reconciliación | Implementado y verificado | Medio si una base interrumpida tiene estructura parcial; el migrador falla y exige revisión manual | `test:migrations`, `db:verify-fresh` | Turso/SQLite; una sola instancia migradora | P0 |
| Dashboard administrativo | Implementado: ventas, comparación, ticket, hora, categoría, sucursal, medios, pedidos y atención, preparación, inventario, canjes, gastos y actividad | Medio por costo de consultas y por categoría histórica tomada del catálogo actual | `test:admin`, `tests/dashboard.test.ts` | Sesión admin, sucursales activas | P0 |
| Filtros Hoy/Ayer/Semana/Mes/Rango y sucursal | Implementado y validado en servidor | Bajo | `tests/dashboard.test.ts`, `test:admin`, `test:finance` | America/Guayaquil | P0 |
| Catálogo de productos | CRUD, precio, receta, foto, activación, desactivación e historial | Medio: carga a Blob requiere token autorizado y comprobación operativa | `test:admin`, `test:catalog` | Vercel Blob opcional | P0 |
| Categorías | Alta, activación y desactivación con historial y comparación sin mayúsculas/acentos | Bajo | `test:admin` | Migración 018 | P1 |
| Caja | Cobro, descuento, IVA, pagos simulados, factura, anulación, cliente del club, búsqueda y filtro de categoría | Medio: no hay venta suspendida ni offline | `test:pos`, `test:customer` | Sesión de personal y stock | P0 |
| Concurrencia de caja | Dos cobros por la última unidad, clave idempotente, rechazo, anulación repetida y cambio de precio | Bajo para el escenario cubierto; falta corte real de transporte | `test:pos`, `test:admin` | Turso write transactions | P1 |
| Inventario | Entradas, mínimos, mermas, transferencias, movimientos y alertas por sucursal | Medio: no hay costos de insumo ni reposición sugerida | `test:admin`, `test:pos`, `test:redemption` | Sucursales autorizadas | P0 |
| Reposición sugerida y costos de receta | Pendiente por falta de costos e historial suficiente | Alto si se publican márgenes sin datos | No aplica | Decisión del propietario | P2 |
| Pedidos web y cocina | Estados, transiciones, aislamiento por sucursal y tablero `/caja/cocina` | Bajo; no se creó una base paralela | `test:checkout`, `test:admin` | Mismas tablas de pedidos | P1 |
| Clientes y fidelización | Registro, sesión, membresía, sellos, canjes e historial | Medio: falta revocación individual de sesiones de cliente | `test:customer`, `test:redemption`, `test:security` | Turso | P1 |
| Identidad demo | HMAC, cédula sintética y rechazo de provincias distintas de 00 en modo demo | Bajo en modo demo; en producción real requiere base de legitimación | `test:customer`, `test:security`, `tests/identity.test.ts` | `DEMO_IDENTITIES`, secreto HMAC | P1 |
| Finanzas | Ingresos por confirmación, gastos, IVA, descuentos, anulaciones, turnos, CSV/PDF y sucursales | Medio: reportes administrativos, no declaración SRI | `test:finance` | Datos de demo | P1 |
| Seguridad de personal | Sesiones revocables en Turso, logout con revocación y límite de intentos por IP | Bajo para el alcance; falta panel para revocar sesiones de otros usuarios | `test:security`, `test:staff` | Migración 017 | P0 |
| Seguridad de clientes | Sesiones persistidas, límites de login/registro, CSRF de origen y cookies HttpOnly | Medio: falta revocación individual visible para el cliente | `test:security`, `test:customer` | Turso | P1 |
| Rendimiento | Índices para dashboard, pedidos y movimientos; una solicitud batch por dashboard | Medio: medir con volumen real antes de optimizar más | `test:admin` | Turso | P2 |
| VibeThon | Ocho módulos cubiertos en demo; precios oficiales siguen pendientes | Alto para admisión si faltan Blob desplegado, cuentas demo y pitch | Suites anteriores + esta rama | Decisión del propietario | P0 |

## Cambios entregados en esta rama

1. **Migraciones seguras:** incorporación de la reconciliación del PR #28, separador SQL robusto y migraciones `016`–`018`.
2. **Dashboard:** comparación con período anterior, ventas por hora y categoría, rendimiento por sucursal, pedidos por atender, tiempo de preparación, gastos por categoría, productos no disponibles por insumos y actividad de mermas/transferencias.
3. **Caja:** búsqueda por nombre o categoría y filtro de categoría sobre el catálogo autorizado.
4. **Inventario:** mermas y transferencias atómicas, idempotentes y auditadas; categorías administrables con historial.
5. **Cocina:** tablero `/caja/cocina` con las mismas transiciones y permisos del servidor.
6. **Seguridad:** sesiones de personal revocables, cierre con revocación y límite de diez fallos por IP cada quince minutos; modo demo de cédula restringido a provincia 00.

## Brechas restantes y decisiones del propietario

- Precios y recetas oficiales: los 21 productos oficiales siguen sin precio confirmado y no son comprables.
- Venta suspendida y modo offline: requieren diseño de reenvío idempotente y resolución de conflictos; no se implementaron.
- Costos de insumos, márgenes y reposición sugerida: no hay datos de costo; no se publican ganancias reales.
- Revocación individual de sesiones de cliente: el cierre invalida la sesión actual, pero no existe una lista de dispositivos para revocar otras sesiones.
- Blob: la carga funciona con token autorizado; falta evidencia en el entorno desplegado.
- Vibe Pack y pitch: requieren definición organizativa y grabación sobre la URL autorizada.

## Pruebas ejecutadas

Entorno: base Turso aislada `rosinelda-ops-demo`, migraciones `001`–`018`, seed y catálogo oficial importado.

| Comando | Resultado |
| --- | --- |
| `lint`, `typecheck`, `test`, `build` | Pasan; 24 pruebas unitarias. |
| `db:verify-fresh`, `test:migrations` | Pasan; 18 migraciones, 0 violaciones FK, 7/7 escenarios. |
| `test:admin` | Pasa; producto, categorías, entradas, mínimos, merma, transferencia, idempotencia, permisos, dashboard y diseño. |
| `test:pos` | Pasa; efectivo, tarjeta, transferencia, factura, anulación, concurrencia, búsqueda y categoría. |
| `test:security` | Pasa; límites, origen, encabezados, robots, revocación de sesión y bloqueo de acceso. |
| `test:finance`, `test:checkout`, `test:customer`, `test:redemption`, `test:branches`, `test:staff`, `test:catalog`, `test:integration`, `test:builder-ui`, `test:builder-photo` | Pasan. |

No se modificó la base de producción ni se ejecutaron servicios externos de pago.
