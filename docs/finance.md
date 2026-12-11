# Finanzas y turnos de caja

El dashboard financiero es una demostración administrativa de Rosinelda Smart. Combina las ventas presenciales de la caja con los pedidos en línea válidos y presenta una comparación entre Local 1 y Local 2. **No es una declaración oficial al SRI**; los importes son ficticios y los pagos son simulados.

## Rutas

- `/admin/finanzas`: dashboard exclusivo de administración.
- `/caja/turno`: apertura y cierre del turno del personal de caja.
- `GET /api/finanzas`: reporte JSON por rango de fechas y sucursal.
- `GET /api/finanzas/export?format=csv|pdf`: exportación administrativa.
- `GET|POST /api/finanzas/gastos`: consulta, registro y anulación de gastos.
- `GET|POST /api/caja/turno`: consulta, apertura y cierre de turnos.

Todas las rutas usan la sesión de caja existente (`rosinelda_pos`). La administración se verifica en el servidor con `staff.role === "admin"`; un cajero recibe `403` en finanzas y gastos, y solo puede consultar sus sucursales asignadas.

## Alcance y aislamiento

- El dashboard solo incluye las sucursales activas de la organización del personal.
- `branchId` se valida en el servidor. Un identificador válido de otra organización o una sucursal inactiva responde `403`.
- El reporte no consulta una sucursal enviada por el navegador sin autorización.
- Las ventas de caja usan `orders.branch_id`; los pedidos en línea usan `public_orders.branch_id`.

## Duplicación y datos históricos

- Los pedidos públicos viven en `public_orders` y `public_order_payments`; la caja usa `orders` y `payments`. Confirmar un pedido público no crea una venta de caja paralela. El reporte suma cada pedido público una sola vez y usa su pago únicamente para el desglose por forma de pago.
- Un pedido público en efectivo se incluye en las ventas netas cuando su estado es válido, pero **no** entra en el efectivo esperado de un turno: el turno solo suma pagos de caja. Si ese efectivo se cobra en mostrador, debe registrarse por el flujo de caja o conciliarse manualmente; el sistema no crea un pago doble.
- Las ventas de caja anteriores a `011_branch_sales.sql` no tienen una sucursal histórica verificable. La migración las asigna a Local 1. No es posible reconstruir si pertenecieron a Local 2.
- Los movimientos de inventario anteriores a `007_loyalty_redemption.sql` pueden no tener `branch_id`; siguen en el saldo global, pero no en `branch_inventory_balances`. El histórico por sucursal anterior a esa migración puede no cuadrar.
- No existen turnos históricos. `expected_cash_cents` solo se calcula para turnos abiertos después de `012_shifts_expenses.sql`.
- Las facturas anuladas se muestran por separado y conservan su número y auditoría. No se reinterpretan como ingresos vigentes.
- Las fechas se agrupan con la zona de Ecuador continental (`-5 horas`). No son periodos fiscales ni una declaración al SRI.

## Qué suma el reporte

- **Ventas de caja pagadas:** `orders.status='paid'`.
- **Ventas de caja anuladas:** `orders.status='void'`, mostradas por separado y excluidas de las ventas netas.
- **Pedidos en línea válidos:** estados `confirmed`, `preparing`, `ready` y `delivered` de `public_orders`.
- **IVA y descuentos:** columnas `tax_cents` y `discount_cents` de las ventas válidas.
- **Formas de pago:** `pos_payment_details.method` para caja y `public_order_payments.method` para pedidos en línea.
- **Gastos:** solo registros `active`; los anulados se conservan y se muestran como anulados, pero no afectan el resultado.
- **Turnos:** fondo inicial, efectivo esperado, efectivo contado y diferencia.

Fórmulas de referencia:

```
ventas netas = ventas pagadas de caja + pedidos en línea válidos
ventas brutas = ventas pagadas + ventas anuladas + pedidos en línea válidos
resultado operativo estimado = ventas netas − IVA − gastos activos
```

El resultado operativo es una estimación administrativa; no incluye costos de recetas, planillas ni obligaciones tributarias.

## Turnos

Un turno pertenece a una sucursal y a un miembro del personal. La base impide dos turnos abiertos para la misma combinación.

- La apertura guarda `opening_cash_cents` y un evento `opened` en `cash_shift_events`.
- Las ventas pagadas mientras el turno está abierto guardan `orders.shift_id`.
- El cierre suma las ventas en efectivo del turno y resta los gastos en efectivo de la sucursal creados durante el turno.
- `difference_cents = counted_cash_cents − expected_cash_cents` se calcula en el servidor y la base lo verifica.
- El cierre guarda un evento `closed` y no se puede repetir con otra clave.

Abrir un turno no es obligatorio para cobrar. Una venta sin turno abierto se atribuye a la sucursal y queda disponible en el reporte, pero no se incluye en el efectivo esperado de un turno.

## Gastos auditados

- Solo administración puede registrar o anular gastos.
- La categoría tiene entre 2 y 40 caracteres; la descripción entre 3 y 200.
- El importe es un entero positivo en centavos y el método es `cash`, `card` o `transfer`.
- Cada gasto usa una clave idempotente.
- La anulación es lógica: cambia a `void` con motivo, autor y fecha. No se borra.
- `expense_audit_events` registra `created` y `voided` con una clave única por evento.

## Exportación

- **CSV:** incluye el aviso de demostración, resumen, comparación por sucursal, ventas diarias y gastos.
- **PDF:** se genera con `pdf-lib` y muestra el mismo alcance administrativo en una presentación imprimible.
- Ambos archivos usan `Cache-Control: private, no-store` y nombres con el rango consultado.
- La exportación vuelve a validar la sesión, el rol y la sucursal; no reutiliza datos del navegador.

## Migraciones

- `011_branch_sales.sql`: agrega `orders.branch_id`, índice por sucursal y asigna las ventas heredadas a Local 1.
- `012_shifts_expenses.sql`: agrega `cash_shifts`, `cash_shift_events`, `expenses`, `expense_audit_events` y `orders.shift_id`.

No se modifican ni se eliminan ventas existentes. Las migraciones son aditivas y pueden aplicarse con `npm.cmd run db:migrate`.

## Prueba reproducible

Con la aplicación activa contra una base de demostración:

```powershell
npm.cmd run test:finance -- --demo http://localhost:3000
```

La prueba comprueba:

- rechazo sin sesión y para el rol cajero;
- aislamiento de una sucursal inexistente;
- apertura idempotente del turno en Local 2;
- venta en efectivo con descuento, atribuida a Local 2 y al turno;
- descuento y restauración del inventario de Local 2 al anular la venta;
- pedido público reportado una sola vez, sin venta de caja paralela ni efectivo de turno;
- gasto en efectivo idempotente y auditado;
- totales, IVA, descuentos, gastos, resultado y efectivo esperado;
- exportación CSV y PDF;
- cierre de turno con diferencia cero y auditoría;
- anulación de la venta y del gasto sin borrar historial;
- interfaz administrativa en escritorio y móvil;
- redirección del cajero fuera de `/admin/finanzas`.

La prueba elimina únicamente sus propios turnos, gastos, pedido público y eventos al finalizar. Las facturas anuladas de prueba se conservan como historial, igual que en las pruebas existentes de caja.

Para generar las capturas reproducibles:

```powershell
$env:FINANCE_SCREENSHOTS_DIR="docs\capturas"
npm.cmd run test:finance -- --demo http://localhost:3000
```

[Reporte en escritorio](capturas/finanzas-escritorio.png) · [Reporte en móvil](capturas/finanzas-movil.png) · [Turno de caja en móvil](capturas/turno-caja-movil.png)
