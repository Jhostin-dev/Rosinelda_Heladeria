# Contrato de caja

La caja usa `/api/caja` con cookie de personal y validación de sucursal en servidor. El mismo contrato alimenta las rutas del panel del personal. Referencias: `lib/pos/model.ts`, `lib/pos/read.ts`, `lib/pos/sales.ts` y [guía de caja](../pos.md).

| Operación | Solicitud | Respuesta y tratamiento |
| --- | --- | --- |
| Abrir sesión | POST JSON `{ action: "login", code }` | `{ ok: true }` y cookie HttpOnly con token de sesión. Usar códigos sintéticos privados por rol. |
| Cerrar sesión | POST JSON `{ action: "logout" }` | Revoca la sesión en `staff_sessions` y elimina la cookie. |
| Catálogo para cobrar | GET `?branchId=<id>` | `PosView` con sucursales permitidas, productos, categorías, IVA y resumen. Solo se muestran productos activos comprables con precio positivo. Cada producto incluye `categoryId` y `categoryName` para búsqueda y filtro local. |
| Cobrar | POST `{ action: "checkout", key, branchId, lines, discount, expectedTotal, customer, payment }` | `SaleResult` aprobado con `invoiceId` o rechazado; preservar la clave durante fallos de conexión. `lines` usa `{ id, quantity }`, importes enteros en centavos. |
| Factura | GET `?numero=<serie-numero>` o `?factura=<id>` | ID o documento autorizado por sucursal. Pantalla `/caja/facturas/[id]` con formatos y reimpresión. |
| Anular | POST `{ action: "void", invoiceId, key, reason }` | Requiere admin, motivo y permiso sobre la sucursal. Restituye stock y revierte sellos dentro de la misma transacción. |
| Pedidos web | `/api/caja/pedidos`, `/api/caja/pedidos/[id]` | Mismas transiciones para `/caja/pedidos` y `/caja/cocina`: confirmar, preparar, listo, entregar o cancelar. El servidor rechaza transiciones inválidas y pedidos de sucursales ajenas. |

`payment` acepta efectivo con `tendered`, tarjeta con `scenario` de prueba y transferencia con `reference`. IVA y precios se recalculan antes de confirmar. Un rechazo registra el intento. Una venta anulada conserva factura y trazabilidad. La identificación por cédula usa exclusivamente datos sintéticos cuando `DEMO_IDENTITIES=1`; en ese modo el servidor rechaza cédulas con provincia distinta de `00`.

El login de personal registra intentos por IP seudonimizada y bloquea diez fallos en quince minutos. Las sesiones duran cuatro horas, se guardan como hash y pueden revocarse individualmente al cerrar sesión. La cookie es HttpOnly, SameSite=Strict y Secure en HTTPS.

Mostrar carga y bloquear doble pulsación mientras se envía. Mostrar el rechazo por separado de un error recuperable de red. El campo de cantidad y la confirmación de anulación deben seguir siendo accesibles por teclado. La búsqueda y el filtro de categoría de la caja son locales sobre el catálogo autorizado; no amplían el alcance de sucursal. Atajos y venta suspendida son propuestas; guardar borradores futuros sin descuento de stock y sin contabilidad. Un modo offline debe diseñar reenvío idempotente y conflictos antes de aceptar cobros.
