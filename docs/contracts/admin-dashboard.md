# Contrato del resumen administrativo

`GET /api/admin/dashboard` responde JSON privado, sin caché, usando la sesión de personal HttpOnly. `/admin` consume el mismo servicio en render de servidor. El contrato de tipos está en `lib/admin/dashboard-model.ts` y la consulta en `lib/admin/dashboard.ts`. El servidor valida rol administrador, organización activa y sucursal autorizada antes de consultar.

## Parámetros

| Parámetro | Valores |
| --- | --- |
| `period` | `today` (por defecto), `yesterday`, `week`, `last7`, `month`, `custom` |
| `from`, `to` | Obligatorios para `custom`; fechas ISO reales, inclusivas, en orden y máximo 366 días |
| `branchId` | ID de una sucursal activa autorizada; omitir para todas |

`week` va del lunes de la semana actual hasta hoy en America/Guayaquil. `last7` cuenta siete días incluido hoy. Los períodos relativos se recalculan en cada solicitud y cambian a medianoche de Guayaquil.

Ejemplo: `GET /api/admin/dashboard?period=custom&from=2026-12-01&to=2026-12-11&branchId=demo-local-1`.

## Respuesta

| Campo | Definición |
| --- | --- |
| `generatedAt`, `timeZone`, `filters` | Instante ISO UTC, `America/Guayaquil` y filtros resultantes. |
| `branches[]` | Opciones autorizadas para los selectores. |
| `sales.today`, `sales.month`, `sales.period` | Conteo y centavos cobrados. Hoy y mes son referencias fijas sujetas a la sucursal. El período incluye promedio redondeado o `null`. |
| `sales.previous` | Mismo período comparable inmediatamente anterior: `from`, `to`, `count`, `cents`, `deltaCents`, `deltaCount` y `deltaPercent` (un decimal, `null` si la base es cero). Para `month` compara el mes anterior alineado por día; para `week`, la semana anterior. |
| `sales.byBranch[]` | Desglose por sucursal autorizada con ceros, ticket promedio y pedidos web por atender. |
| `sales.byMethod`, `sales.byMethodCounts` | Importes y cantidad de ventas por efectivo, tarjeta y transferencia. |
| `sales.byHour[]` | 24 cubos horarios (`0`–`23`) de la hora local de reconocimiento, con conteo e importe. |
| `sales.byCategory[]` | Unidades e importe por categoría actual del producto; las configuraciones personalizadas se agrupan como «Personalizados». |
| `sales.onlineCashPending` | Conteo e importe de efectivo web pendiente para pedidos confirmados del período. Es una serie separada. |
| `orders` | Total y desglose de pedidos web creados en el período. `attention` muestra pendientes, abiertos (pendiente, confirmado, en preparación o listo) y la antigüedad del pendiente más antiguo. |
| `products.best`, `products.lowRotation` | Hasta 8 más vendidos y hasta 5 de menor rotación entre ventas observadas. Baja rotación devuelve `null` hasta 7 días, 10 ventas y 2 referencias observadas. Un ID nulo representa una configuración personalizada. |
| `products.unavailable[]` | Hasta 12 productos comprables con receta que no alcanzan los insumos requeridos en alguna sucursal elegida. |
| `expensesCents`, `expenses.byCategory[]` | Gastos activos del período y su desglose por categoría. |
| `cash` | Turnos abiertos actuales y diferencia neta/contador de cierres dentro del período. |
| `stock`, `rewards`, `preparation` | Stock bajo/agotado, solicitudes de canje pendientes/completadas y tiempo medio de preparación (minutos entre confirmación y listo) con cantidad de muestras. |
| `alerts[]`, `activity[]` | Alertas tipadas con valor y unidad, y hasta 15 acciones del período. La actividad incluye entradas, mermas y transferencias de inventario, gastos, turnos y cambios de producto. |

### Fechas y reconocimiento

Un cobro POS vigente se cuenta al crear su venta. El pedido web se reconoce cuando está confirmado y tiene un pago simulado de tarjeta autorizado y registrado. La fecha es `confirmed_at` en Guayaquil; los legados confirmados sin esa fecha usan `created_at`. El efectivo web que sigue pendiente se informa por separado. Pedidos cancelados, ventas anuladas, recompensas y autorizaciones sin pedido confirmado quedan fuera. El resumen de operaciones y el reporte financiero comparten ese criterio.

La categoría de una venta se toma de la categoría actual del producto, porque el detalle histórico no guarda una copia de la categoría. Los costos y márgenes no se publican mientras no existan costos de insumos registrados.

### Estados

`400` filtro inválido, `401` sesión requerida, `403` rol o sucursal ajena, `503` datos temporalmente indisponibles. El cuerpo de error es `{ "error": "mensaje" }`. Sin ventas, los importes y conteos son cero y el promedio es `null`. Renderiza el estado vacío y permite volver a Hoy cuando haya filtros inválidos.
