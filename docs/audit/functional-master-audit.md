# Auditoría funcional maestra

## Alcance

Auditoría de `origin/main` (`c1fbcc8`) y de las ramas pendientes al inicio. La implementación funcional parte de `ddb618a` (#23), que contiene #19 y #20. El [diagnóstico anterior](https://github.com/Jhostin-dev/Rosinelda_Heladeria/pull/21) y las bases oficiales del reto, pp. 2–5, sirven de referencia. La revisión visual se mantiene en el trabajo correspondiente. Los resultados recientes, estados de PR y restricciones de pruebas se detallan en el [plan](pr-integration-plan.md).

## Matriz funcional

| Módulo y ruta | API / servicio | Datos principales | Rol | Estado, evidencia y prioridad |
| --- | --- | --- | --- | --- |
| Landing y contacto `/` | Componentes de servidor / `lib/catalog.ts` | Productos, categorías, promociones, imágenes | Público | Parcial. Lee Turso; faltaban los destinos oficiales de contacto. Enlaces proporcionados en esta fase. P1. |
| Catálogo `/catalogo`, `/catalogo/[id]` | `lib/catalog.ts` | `products`, `categories`, `product_images`, `product_gallery_images` | Público | Base #23 contiene #20. Prueba oficial de los 21 productos; comercialización pendiente de precios/recetas validados. P1. |
| Constructor `/constructor` | `lib/builder/repository.ts`, `/api/carrito` | `builder_options`, `recipes`, `recipe_items` | Público | Funcional con seed. Alternativas visuales #18, #22 y #24. La auditoría no cambia sus componentes. P2. |
| Carrito y checkout `/carrito`, `/checkout` | `/api/carrito`, `/api/pedidos`; repositorio de carrito y servicio de pedidos | `carts`, `cart_items`, `public_orders`, `public_order_items`, `public_order_payments` | Público / cliente | Regresión de cambio de precio, registro idempotente y stock insuficiente en suites de checkout/integración. P1 para cualquier regresión de integridad. |
| Seguimiento `/pedido/[code]` y pedidos del cliente | `lib/public-orders/service.ts` | `public_orders`, `public_order_events`, `public_order_items` | Público por código / cliente para historial | Parcial. #21 restringe los datos expuestos por código. Mantener separado el historial privado. P1. |
| Pedidos del personal `/caja/pedidos` | `/api/caja/pedidos` y `[id]`; `lib/public-orders/service.ts` | `public_orders`, `public_order_stock_movements`, `public_order_events` | Personal asignado | Verificado por checkout en demo. Preparación, listo, entregado y cancelación existentes; tablero de cocina es extra sobre los mismos datos. P2. |
| Caja `/caja`, `/caja/ventas` | `/api/caja`; `lib/pos/read.ts`, `sales.ts` | `orders`, `order_items`, `payments`, `tax_rates` | Personal asignado | Verificación de cobro, centavos, descuento, impuestos y concurrencia. Falta búsqueda por categoría y nombre; venta suspendida/offline requieren diseño separado. P2. |
| Pago e impresión `/caja/facturas` | `/api/caja`; `lib/pos` | `payment_attempts`, `pos_checkout_requests`, `invoices`, `invoice_voids` | Personal asignado; anulación admin | Verificados pagos simulados y reversión; formatos PDF del #19. Impresión física y casos de reinicio sin respuesta siguen pendientes. P1. |
| Productos `/admin/productos` | `/api/admin/productos`; `lib/admin/catalog.ts`, `photos.ts` | `products`, `product_price_history`, `product_images`, `recipes`, `admin_product_changes` | Admin | #23 verificado con UI y Turso. Las facturas conservan precio/importe en el detalle de venta. Carga Blob requiere almacén autorizado. P0 si se entrega la versión de `main` sin #23. |
| Inventario `/admin/inventario` | `/api/admin/inventario`; `lib/admin/inventory.ts` | `stock_movements`, `inventory_receipts`, `branch_inventory_minimums`, `branch_inventory_status` | Admin y sucursal autorizada | #23 verificado. Entradas idempotentes, mínimos y saldos históricos; mermas, transferencias y costos están pendientes. P0 en `main` antes de integrar #23. |
| Sucursales `/sucursales` | `/api/sucursales`; `lib/branches/repository.ts` | `branches`, `organizations`, `staff_branch_assignments`, `branch_assignment_events` | Personal; gestión admin | Pruebas de asignación, revocación y aislamiento. Catálogo sigue siendo global al negocio y no está segmentado por organización. P1 si se amplía a múltiples negocios. |
| Turnos `/caja/turno` | `/api/caja/turno`; `lib/cash/shifts.ts` | `cash_shifts`, `cash_shift_events`, `orders`, `expenses` | Personal con scope | Suites financieras. Diferencia igual a contado menos esperado; la apertura, cierre y gastos tienen bitácora. P1 para conciliación. |
| Finanzas `/admin/finanzas` | `/api/finanzas`, `/api/finanzas/gastos`, `/api/finanzas/export` | POS, pedidos públicos, gastos, turnos | Admin | Parcial al inicio. El informe tomaba la creación de pedidos web como fecha contable y sumaba efectivo online marcado pendiente. FIN-02. |
| Operaciones `/admin` | Inicialmente enlaces; contrato nuevo `/api/admin/dashboard` | Venta, pedidos, actividad de tienda, turnos, gastos, canjes, stock | Admin | P1 prioritario. Necesitaba alcance de sucursal y un criterio contable común antes de mostrar métricas. |
| Club `/mi-cuenta`, `/mis-recompensas`, `/caja/canjes` | `/api/cuenta`, `/api/cuenta/recompensas`, `/api/caja/recompensas` | `customer_accounts`, `customer_sessions`, libros de sellos y solicitudes de canje | Cliente / personal asignado | Pruebas de cancelación y canje idempotente. #16 agrega cédula HMAC; preparar únicamente identificadores ficticios. P1. |
| Identidad / acceso | `lib/customers/auth.ts`, `lib/pos/auth.ts` y cookies de sesión | `customer_sessions`, registros de intentos, `staff_users` | Todos | Sesiones cliente persistidas y limitadas. El personal tiene un código por rol, expiración HMAC y cierre que solo limpia la cookie. Pendientes revocación individual y rate limiting específico del personal. P1. |

## Diagnóstico y decisiones antes de implementar

- **FIN-02.** Los pedidos web guardan su creación y confirmación por separado. La autorización simulada de tarjeta se registra al solicitar, y el pedido entra a operación al confirmarlo. La fecha de ingreso operativo será la confirmación en America/Guayaquil. En pedidos legados confirmados sin fecha se conservará la fecha de creación. El efectivo online queda pendiente hasta que exista un evento de cobro persistido. Una entrega por sí sola no vale como comprobación de cobro. El informe excluirá el efectivo online pendiente de ingresos y el panel lo hará visible por separado. Las anuladas se mantienen en la cifra de anulación de finanzas y se excluyen del ingreso vigente. La contabilidad usa centavos.
- **Scope y datos.** El dashboard reutilizará la autorización de sucursales activas de la organización. Se consultarán eventos y estados de origen, sin tablas paralelas. Las alertas distinguirán inventario bajo y agotado, pedidos pendientes, turnos abiertos 12 horas o más y diferencias de caja en el intervalo. Productos visibles sin precio e imágenes ausentes son indicadores globales del negocio. Ninguna métrica requiere API externa.
- **Retención de caja.** Una venta suspendida, transferencias, mermas y sincronización offline requieren diseño transaccional adicional. Esta fase no crea modelos paralelos ni reembolsos bancarios.
- **Datos y publicación.** El seed fija precios de prueba, no precios de la carta real. Los usuarios demo son cuentas ficticias y sus códigos se conservan fuera del repositorio. La edición reiterada del catálogo importado debe proteger los precios históricos y documentar el impacto de recargar el importador.

## Cumplimiento VibeThon

| Requisito | Evidencia y riesgo de admisión |
| --- | --- |
| Catálogo CRUD | #23 demuestra alta, precio, receta, estado e imagen referenciada en Turso; queda integrar y aplicar migraciones, cargar imagen en Blob autorizado y demostrar el catálogo que usará el jurado. |
| POS | Suite de cobros y totales enteros, verificados con cupo y stock. |
| Pago simulado | Caja registra efectivo, tarjeta y transferencia; no requiere servicios externos. |
| Facturas | Secuencia, conservación de importes y restauración por anulación. #19 aporta las opciones de impresión. |
| Inventario | #23 cubre entrada, mínimos y movimientos por sucursal. Disponible en esa rama, pendiente de publicación en la versión final. |
| Panel de gestión | Caja/finanzas preexistentes. El nuevo contrato ejecutivo concentra períodos, estados y alertas. |
| Acceso por rol | Admin, cajero y cliente probados. Revocación individual del personal y modo exclusivo de cédula demo pendientes. |
| Sitio promocional | Turso en catálogo y promociones; verificar assets del catálogo elegido en Vercel y enlaces suministrados. |

Turso y el repositorio público están demostrados. Vercel Preview y Production se verifican por separado; variables, logs y Blob necesitan acceso del propietario. La identidad y microinteracción exactas del Vibe Pack, las credenciales de jurado de alcance limitado, el mapa de datos en el README y el pitch final de 2–4 minutos son comprobaciones de entrega. El [mapa de la base](../database.md) y las [instrucciones de demo](../preview.md) son el punto de partida.

## Plan técnico

1. Fijar criterio financiero y filtros estrictos antes de publicar el resumen.
2. Entregar un endpoint de solo lectura y componentes temporales mínimos para permitir trabajo independiente de diseño.
3. Consolidar #19, #20 y #23. Validar migraciones junto con #16 y conservar privacidad de #21. Repetir pruebas con demo aislada y verificar el despliegue con credenciales autorizadas.
4. Priorizar revocación y límites de personal, caja rápida, liquidación explícita de efectivo online y pruebas de corte/reintento. Posponer modo offline y estimación de utilidad real mientras no haya sincronización y costos completos.

## Entorno operativo y cuentas demo

La comprobación pública por HTTP devolvió 200 para landing, catálogo y constructor, y 404 para `/admin`, `/admin/productos` y `/admin/inventario` en Production. El código del panel está en PR abiertos. Se deben validar variables, conexión completa, cookies, logs y Blob desde la cuenta autorizada de Vercel. El proyecto nuevo usa `rosinelda-admin-demo` para pruebas; Production recibió solo consultas públicas.

Para el jurado, aplicar migraciones y `db:seed -- --demo` en Turso de demostración. Definir `POS_ADMIN_CODE` y `POS_CASHIER_CODE` distintos, con valores privados y fuera del Git, e iniciar ambos por `/caja`. La cuenta de cliente sin privilegios del seed está documentada en [cuentas del club](../customers.md). Mantener los datos de identidad ficticios cuando se integre #16. La revocación específica de una sesión de personal sigue pendiente.
