# Contrato de caja

La caja usa `/api/caja` con cookie de personal y validación de sucursal en servidor. El mismo contrato alimenta las rutas del panel del personal. Referencias: `lib/pos/model.ts`, `lib/pos/read.ts`, `lib/pos/sales.ts` y [guía de caja](../pos.md).

| Operación | Solicitud | Respuesta y tratamiento |
| --- | --- | --- |
| Abrir sesión | POST JSON `{ action: "login", code }` | `{ ok: true }` y cookie HttpOnly. Usar códigos sintéticos privados por rol. |
| Catálogo para cobrar | GET `?branchId=<id>` | `PosView` con sucursales permitidas, productos, IVA y resumen. Solo se muestran productos activos comprables con precio positivo. Mostrar filtros de nombre/categoría en un diseño futuro a partir de los datos autorizados. La categoría aún no forma parte de `PosView.products`. |
| Cobrar | POST `{ action: "checkout", key, branchId, lines, discount, expectedTotal, customer, payment }` | `SaleResult` aprobado con `invoiceId` o rechazado; preservar la clave durante fallos de conexión. `lines` usa `{ id, quantity }`, importes enteros en centavos. |
| Factura | GET `?numero=<serie-numero>` o `?factura=<id>` | ID o documento autorizado por sucursal. Pantalla `/caja/facturas/[id]` con formatos y reimpresión. |
| Anular | POST `{ action: "void", invoiceId, key, reason }` | Requiere admin, motivo y permiso sobre la sucursal. Restituye stock y revierte sellos dentro de la misma transacción. |
| Turno y pedidos | `/api/caja/turno`, `/api/caja/pedidos`, `/api/caja/pedidos/[id]` | Separados con autorización por sucursal; para cocina, usar las mismas transiciones. |

`payment` acepta efectivo con `tendered`, tarjeta con `scenario` de prueba y transferencia con `reference`. IVA y precios se recalculan antes de confirmar. Un rechazo registra el intento. Una venta anulada conserva factura y trazabilidad. La identificación por cédula depende de #16 y usa solo datos sintéticos para demo.

Mostrar carga y bloquear doble pulsación mientras se envía. Mostrar el rechazo por separado de un error recuperable de red. El campo de cantidad y la confirmación de anulación deben seguir siendo accesibles por teclado. Atajos y venta suspendida son propuestas; guardar borradores futuros sin descuento de stock y sin contabilidad. Un modo offline debe diseñar reenvío idempotente y conflictos antes de aceptar cobros.
