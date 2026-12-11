# Caja de Rosinelda Smart

La caja de demostración usa Turso Cloud y está disponible en `/caja`. Las facturas internas se consultan desde el dashboard por número o desde el resultado de cada cobro. La caja permite operar cualquier sucursal activa asignada al personal; un administrador puede elegir entre todas las sucursales de su organización.

## Configurar la caja

1. Usa una base de demostración de Turso. Configura `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` como variables privadas del servidor.
2. Define `POS_ADMIN_CODE` y `POS_CASHIER_CODE` en `.env.local` para desarrollo y en las variables privadas del entorno de Vercel correspondiente. Usa códigos aleatorios distintos, de al menos 16 caracteres. El cajero puede cobrar y consultar facturas. El administrador puede además anularlas.
3. Ejecuta los comandos desde la raíz del proyecto:

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run dev
```

Abre `/caja` en la URL marcada como Local, introduce el código de tu rol y selecciona productos. La tasa de IVA de caja sale de la fila vigente en `tax_rates`. El seed instala una tasa ficticia del 15 % únicamente si la tabla está vacía. La estimación del carrito público conserva su configuración independiente.

## Cobros y facturas

- **Efectivo.** Introduce el importe recibido. El servidor calcula el vuelto y registra como rechazados los intentos de importe insuficiente.
- **Tarjeta simulada.** Selecciona aprobar o rechazar. El resultado se registra sin solicitar datos de tarjeta.
- **Transferencia simulada.** Introduce una referencia ficticia alfanumérica de 6 a 32 caracteres, que empiece con letra. Una referencia aprobada solo puede usarse una vez.
- **Anulación.** Con el rol administrador, abre una factura válida e indica el motivo. La factura conserva su número y su historial. El servidor compensa el inventario y los puntos en la misma transacción.

Cada cobro se identifica por una clave idempotente y un resumen de la solicitud. Un reintento con la misma clave y contenido recupera el resultado original. Tras una interrupción de red, la interfaz conserva la solicitud en la pestaña para reintentar. Los intentos rechazados conservan su detalle sin confirmar el pedido, descontar existencias o asignar factura. Si falta stock, el servidor bloquea la solicitud antes de iniciar el intento de pago.

`pos_payment_details` guarda el método de caja, la referencia de transferencia y el efectivo recibido y devuelto. `payments` conserva la compatibilidad con la relación existente a `invoices`. Para reportes y facturas, la forma de pago canónica de una venta de caja viene de `pos_payment_details.method`. Para ventas anteriores se conserva el método de `payments`. La serie interna `DEMO` no corresponde a facturación fiscal.

El dashboard filtra ventas vigentes del día en hora de Ecuador continental. Las alertas iniciales se activan a 100 g o menos para gramos y a 5 unidades o menos para las demás unidades del seed.

## Pedidos en línea

La caja enlaza a `/caja/pedidos`, donde el personal autorizado confirma pedidos públicos, los pasa a preparación, los marca listos, los entrega o los cancela. La confirmación consume inventario de la sucursal y la cancelación lo restaura. Consulta la [guía de checkout](checkout.md).

## Canje de recompensas

La caja incluye un panel para buscar solicitudes `REC-XXXXXXXX`. El cajero solo puede confirmar solicitudes de sucursales autorizadas. La confirmación descuenta la receta del inventario de la sucursal, consume los sellos una sola vez y no crea un pago ni una factura ficticia. Consulta la [guía de canje](redemption.md).

## Sucursales, inventario y atribución

El selector de sucursal de la caja consulta `GET /api/caja?branchId=...`. El servidor valida la sucursal con `canUseBranch` y no confía en el identificador del navegador. Cada cobro guarda `orders.branch_id`, descuenta `branch_inventory_balances` de esa sucursal y registra el movimiento de stock con el mismo `branch_id`. La anulación compensa el inventario de la sucursal de la factura.

Si el cliente no envía `branchId`, la caja conserva la compatibilidad con Local 1. Las facturas y el dashboard diario solo muestran la sucursal activa. Los cajeros únicamente ven las sucursales activas que tienen asignadas; un intento de operar otra responde `403`.

## Turnos de caja

`/caja/turno` permite abrir y cerrar un turno. Solo puede existir un turno abierto por sucursal y cajero. La apertura exige un fondo inicial y una clave idempotente. El cierre calcula:

```
efectivo esperado = fondo inicial + ventas en efectivo del turno − gastos en efectivo del turno
diferencia = efectivo contado − efectivo esperado
```

Las ventas cobradas mientras el turno está abierto guardan `orders.shift_id`. Si no hay turno abierto, la venta se atribuye igualmente a la sucursal, pero no a un turno. El cierre registra `cash_shift_events` y no se puede repetir con otra clave. Los administradores pueden cerrar turnos de su organización; un cajero solo cierra el propio.

## Reportes financieros

`/admin/finanzas` es exclusivo de administración. Combina ventas pagadas de caja y pedidos en línea válidos, y muestra por separado las facturas anuladas. Incluye IVA, descuentos, formas de pago, gastos auditados, turnos y comparación entre sucursales. Las exportaciones CSV y PDF usan `GET /api/finanzas/export` y son reportes administrativos de demostración, no declaraciones oficiales al SRI. Consulta la [guía financiera](finance.md).

## Pruebas reproducibles

Con la aplicación activa contra datos de demostración:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:pos -- --demo http://localhost:3000
npm.cmd run test:finance -- --demo http://localhost:3000
```

Si prefieres usar Edge instalado, define `POS_BROWSER_CHANNEL=msedge` en el entorno de la prueba. `POS_SCREENSHOTS_DIR` permite guardar las capturas. La prueba genera ventas y facturas de demostración, verifica los intentos y el inventario directamente en Turso y anula las ventas de prueba. Los eventos y las facturas anuladas se conservan en el historial.

La prueba comprueba aprobación y rechazo, descuento, vuelto, factura consultable e imprimible, restauración de stock, falta de existencias, transferencias repetidas, reintentos simultáneos y dos ventas en competencia por el mismo inventario.

## Integración de ramas

Los PR #2 y #3 siguen abiertos contra `main`. Al iniciar esta fase, ambos se integraban limpiamente con `main` y los 18 commits del PR #2 aparecían como ancestros del PR #3, con los mismos hashes. Comparten los 48 archivos del cambio original del PR #2, incluidos la landing, el catálogo, el constructor, el carrito y la primera migración. El PR #3 agrega las migraciones `002` y `003`, la verificación y documentación del esquema. También modifica `README.md`, `db/demo.sql`, `package.json`, `scripts/test-turso.mjs` y `app/api/carrito/route.ts`.

Orden propuesto: PR #2, PR #3, PR de ventas. Conserva los hashes originales con merge commits o avance rápido. La rama de ventas parte del estado del PR #3.

## Resultado en la base de demostración

Las ejecuciones de la prueba registraron 13 intentos, de los cuales 9 fueron aprobados y 4 rechazados. Las 9 facturas de prueba quedaron anuladas. El inventario final se restauró a 50 copas, 2500 g de vainilla y 2500 g de salsa de fresa. Turso devolvió cero violaciones de claves foráneas después de las pruebas.

[Vista de caja](capturas/fase3-caja.webp) · [Caja móvil](capturas/fase3-caja-movil.webp) · [Factura interna](capturas/fase3-factura.webp)
