# Informe E2E de lanzamiento

## Entorno

- Build de producción de `main` (`967e0d1`) ejecutado localmente con `next start`.
- Base Turso aislada `rosinelda-ops-demo`, 20 migraciones.
- No se ejecutaron escrituras sobre `rosinelda-smart-db` ni sobre el despliegue comercial.
- Navegador Playwright Chromium; 390/768/1024/1440 px.

## Suites ejecutadas

| Comando | Resultado | Evidencia |
| --- | --- | --- |
| `lint` | Pasa | Sin errores ESLint |
| `typecheck` | Pasa | Sin errores TypeScript |
| `test` | Pasa | 42 pruebas unitarias, incluidas 11 de preflight y 4 del runbook de migración |
| `build` | Pasa | 44 rutas generadas |
| `db:verify-fresh` | Pasa | 20 migraciones, 69 tablas, 5 vistas, 0 FK |
| `test:migrations` | Pasa | 7/7 escenarios; 20 migraciones idempotentes |
| `check:client-secrets` | Pasa | 99 archivos después del build; 0 secretos expuestos |
| `release:check` | Aislado: `warning`/0; producción: `blocked`/1; conexión inválida: `incomplete`/2 | Distingue éxito, bloqueo y consulta no verificable |
| `test:login` | Pasa | Roles automáticos, empleados, demos, expiración, teclado y responsive |
| `test:login-presentation` | Pasa | 6 anchos, teclado, movimiento reducido, carga, error y 404 |
| `test:admin` | Pasa | Producto, receta, foto, stock, precio, venta, factura, desactivación, merma, transferencia y concurrencia de transferencia |
| `test:pos` | Pasa | Efectivo, tarjeta, transferencia, factura, anulación, concurrencia e inventario |
| `test:finance` | Pasa | Turnos, gastos, reportes, CSV/PDF y anulaciones |
| `test:security` | Pasa | Origen, cookies, límites, revocación y headers |
| `test:customer` | Pasa | Registro, login, historial, sellos y anulación |
| `test:checkout` | Pasa | Pedido, reprecio, stock, idempotencia, transiciones y aislamiento |
| `test:redemption` | Pasa | Solicitud, confirmación, doble canje, rollback y auditoría |
| `test:branches` | Pasa | Asignaciones, revocación, aislamiento y caja |
| `test:staff` | Pasa | Navegación, permisos y PDF en tres tamaños |
| `test:catalog` | Pasa | 21 oficiales, 8 categorías, sin demo público, imágenes completas |
| `test:integration` | Pasa | Catálogo, constructor, recetas, carrito e IVA |
| `test:builder-ui` | Pasa | 320–1440 px, teclado, movimiento reducido y carrito |
| `test:builder-photo` | Pasa | Capas fotográficas, oclusión, coberturas y carrito |
| `test:v2-ui` | Pasa | 32 vistas, consola, imágenes, filtros y responsive |

Las suites que escriben inventario se ejecutaron secuencialmente sobre la base aislada. La matriz completa se ejecutó sobre el código de #36; tras el merge visual #37 se repitieron `lint`, `typecheck`, `test`, `build`, `test:migrations`, `test:login`, `test:login-presentation`, `test:v2-ui` y `test:admin`. Los cambios de #37 son visuales y no modificaron las rutas de datos.

## Recorrido comercial cubierto

1. **Administración:** `test-admin` crea producto ficticio, categoría, precio, receta, foto de galería, entrada de stock, mínimo, merma y transferencia.
2. **Caja:** `test-pos` e `test-customer` cobran, emiten factura, consultan historial, descuentan stock y anulan con reposición.
3. **Cocina:** `test-checkout` recorre confirmación, preparación, listo, entrega y cancelación; `/caja/cocina` responde y comparte las mismas transiciones.
4. **Dashboard:** `test-admin` y `test-finance` validan ventas, métodos de pago, gastos, turnos, canjes y actividad.
5. **Anulación:** `test-pos` y `test-customer` verifican stock restituido, auditoría y exclusión del ingreso vigente.
6. **Concurrencia:** `test-pos` cubre dos ventas de la última unidad, reintento idempotente y anulación repetida; `test-admin` añade dos transferencias simultáneas sobre el mismo stock.
7. **Empleados:** `test-login` cubre desactivación con sesión activa y cambio de contraseña con revocación.

## Concurrencia de transferencias añadida

`test-admin` ahora ejecuta dos transferencias con claves distintas por el mismo inventario. Resultado: una responde 200 y la otra 409, el origen queda en 0, el destino recibe exactamente una transferencia y se conserva la auditoría. Esto verifica la serialización de escrituras y el control de stock dentro de la transacción.

## Fallos y correcciones

- No hubo fallos en la ejecución final.
- Durante fases previas se detectó que las pruebas de cliente podían agotar el límite de identificación del personal; se corrigió el servicio para no registrar intentos de personal cuando el identificador no corresponde a una cuenta de personal.
- Se corrigió el acceso del personal a la organización para usar el ID en lugar del nombre al crear empleados.
- No se modificó producción para corregir estos hallazgos.

## Cobertura no verificada

- Carga real a Vercel Blob.
- Commit y variables exactas del despliegue de Vercel.
- Login de personal en producción mientras falten 016–020.
- Preview demo en Vercel.
- Vibe Pack/microinteracción oficial.
- Precios/recetas oficiales.
