# Contrato del resumen administrativo

El tipo `AdminDashboard` en `lib/admin/dashboard-model.ts` es el contrato de consumo. `GET /api/admin/dashboard` usa la sesión de personal HttpOnly y responde JSON privado, sin caché. El servidor valida administrador, organización activa y sucursal. `/admin` consume el mismo servicio en render de servidor. La interfaz temporal reutiliza los componentes y clases existentes.

## Parámetros

| Parámetro | Valores |
| --- | --- |
| `period` | `today` (por defecto), `yesterday`, `last7`, `month`, `custom` |
| `from`, `to` | Obligatorios para `custom`; fechas ISO reales, inclusivas, en orden y máximo 366 días |
| `branchId` | ID de una sucursal activa autorizada; omitir para todas |

Ejemplo: `GET /api/admin/dashboard?period=custom&from=2026-12-01&to=2026-12-11&branchId=demo-local-1`.

## Respuesta

| Campo | Definición |
| --- | --- |
| `generatedAt`, `timeZone`, `filters` | Instante ISO UTC, America/Guayaquil y filtros resultantes. |
| `branches[]` | Opciones autorizadas para mostrar los selectores. |
| `sales.today`, `sales.month`, `sales.period` | Conteo y centavos cobrados. Hoy y mes son referencias fijas, sujetas a la sucursal. El período incluye promedio redondeado o `null`. |
| `sales.byBranch[]`, `sales.byMethod` | Desgloses de la venta del período, con ceros para sucursales autorizadas y medios de pago sin actividad. |
| `sales.onlineCashPending` | Conteo e importe de efectivo web pendiente para pedidos confirmados del período. Es una serie separada. |
| `orders` | Total y desglose de pedidos web creados en el período, agrupados por estado actual. `ready` es preparado, `delivered` entregado. |
| `products.best`, `products.lowRotation` | Hasta 8 más vendidos y hasta 5 de menor rotación entre ventas observadas. Baja rotación devuelve `null` hasta 7 días, 10 ventas y 2 referencias observadas. Un ID nulo representa una configuración personalizada. |
| `expensesCents`, `cash` | Gastos activos del período, turnos abiertos actuales y diferencia neta/contador de cierres dentro del período. |
| `stock`, `rewards` | Stock bajo/agotado y solicitudes pendientes en el momento de la consulta, y canjes completados en el período. Los canjes quedan fuera de los ingresos. |
| `alerts[]`, `activity[]` | Alertas tipadas con valor y unidad, y hasta 15 acciones del período. Incluye inventario, pendientes web, turnos de 12 h o más, diferencias, precio pendiente e imágenes sin registro. Los avisos de catálogo son globales. Actividad global de productos se incluye cuando se eligen todas las sucursales. |

### Fechas y reconocimiento

Un cobro POS vigente se cuenta al crear su venta. El pedido web se reconoce cuando está confirmado y tiene un pago simulado de tarjeta autorizado y registrado. La fecha es `confirmed_at` en Guayaquil; los legados confirmados sin esa fecha usan `created_at`. El efectivo web que sigue pendiente se informa por separado. Pedidos cancelados, ventas anuladas, recompensas y autorizaciones sin pedido confirmado quedan fuera. El resumen de operaciones y el reporte financiero comparten ese criterio.

### Estados

`400` filtro inválido, `401` sesión requerida, `403` rol o sucursal ajena, `503` datos temporalmente indisponibles. El cuerpo de error es `{ "error": "mensaje" }`. Sin ventas, los importes y conteos son cero y el promedio es `null`. Renderiza el estado vacío y permite volver a Hoy cuando haya filtros inválidos.
