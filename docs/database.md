# Esquema de Rosinelda Smart

El almacenamiento es Turso Cloud. La aplicación y los scripts administrativos leen las credenciales únicamente del entorno del servidor. La configuración sigue los requisitos del reto entregados en el proyecto. La [convocatoria pública de VibeThon 2026](https://utn-web-ieeesb.vercel.app/eventos) no publica el detalle técnico del reto.

## Mapa de relaciones

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : agrupa
  PRODUCTS ||--o| PRODUCT_IMAGES : portada
  PRODUCTS ||--o{ PRODUCT_GALLERY_IMAGES : galeria
  PRODUCTS ||--o{ PRODUCT_PRICE_HISTORY : historial
  PRODUCTS o|--o| RECIPES : receta_base
  RECIPES ||--o{ BUILDER_OPTIONS : define
  RECIPES ||--o{ RECIPE_ITEMS : compone
  INGREDIENTS ||--o{ RECIPE_ITEMS : ingrediente
  INGREDIENTS ||--o{ STOCK_MOVEMENTS : movimiento
  CARTS ||--o{ CART_ITEMS : contiene
  PRODUCTS o|--o{ CART_ITEMS : producto
  CARTS o|--o| ORDERS : convierte
  CUSTOMERS o|--o{ ORDERS : cliente
  CUSTOMERS ||--o| CUSTOMER_ACCOUNTS : credenciales
  CUSTOMERS ||--o{ CUSTOMER_SESSIONS : sesiones
  STAFF_USERS ||--o{ ORDERS : registra
  TAX_RATES ||--o{ ORDERS : tasa_aplicada
  ORDERS ||--o{ ORDER_ITEMS : contiene
  PRODUCTS o|--o{ ORDER_ITEMS : producto
  ORDER_ITEMS ||--o{ ORDER_ITEM_RECIPES : conserva
  RECIPES ||--o{ ORDER_ITEM_RECIPES : referencia
  ORDERS ||--o{ PAYMENT_ATTEMPTS : intenta
  PAYMENT_ATTEMPTS ||--o| PAYMENTS : confirma
  PAYMENTS ||--o| INVOICES : factura
  INVOICE_SERIES ||--o{ INVOICES : numera
  INVOICES ||--o| INVOICE_VOIDS : anula
  STAFF_USERS ||--o{ INVOICE_VOIDS : autoriza
  PROMOTIONS ||--o{ PROMOTION_PRODUCTS : alcance
  PRODUCTS ||--o{ PROMOTION_PRODUCTS : producto
  PROMOTIONS ||--o{ ORDER_PROMOTIONS : aplica
  ORDERS ||--o{ ORDER_PROMOTIONS : descuento
  PRODUCTS ||--o{ LOYALTY_REWARDS : recompensa
  CUSTOMERS ||--o{ LOYALTY_ENTRIES : titular
  ORDERS ||--o{ LOYALTY_ENTRIES : origen
  LOYALTY_REWARDS o|--o{ LOYALTY_ENTRIES : canje
  LOYALTY_ENTRIES o|--o| LOYALTY_ENTRIES : revierte
  ORGANIZATIONS ||--o{ BRANCHES : agrupa
  BRANCHES ||--o{ STAFF_BRANCH_ASSIGNMENTS : asigna
  BRANCHES ||--o{ STOCK_MOVEMENTS : inventario
  CUSTOMERS ||--o{ LOYALTY_REDEMPTION_REQUESTS : solicita
  LOYALTY_REWARDS ||--o{ LOYALTY_REDEMPTION_REQUESTS : premio
  BRANCHES ||--o{ LOYALTY_REDEMPTION_REQUESTS : retiro
  LOYALTY_REDEMPTION_REQUESTS ||--o| LOYALTY_REDEMPTIONS : confirma
  LOYALTY_REDEMPTIONS ||--o{ LOYALTY_REDEMPTION_MOVEMENTS : consume
  INGREDIENTS ||--o{ LOYALTY_REDEMPTION_MOVEMENTS : ingrediente
  LOYALTY_REDEMPTION_REQUESTS ||--o{ LOYALTY_REDEMPTION_AUDIT : audita
  CUSTOMERS ||--o{ PUBLIC_ORDERS : realiza
  BRANCHES ||--o{ PUBLIC_ORDERS : atiende
  PUBLIC_ORDERS ||--o{ PUBLIC_ORDER_ITEMS : contiene
  PUBLIC_ORDER_ITEMS ||--o{ PUBLIC_ORDER_ITEM_RECIPES : conserva
  PUBLIC_ORDERS ||--o| PUBLIC_ORDER_PAYMENTS : pago
  PUBLIC_ORDERS ||--o{ PUBLIC_ORDER_STOCK_MOVEMENTS : inventario
  PUBLIC_ORDERS ||--o{ PUBLIC_ORDER_EVENTS : historial
  PUBLIC_ORDERS ||--o{ PUBLIC_ORDER_LOYALTY_ENTRIES : sello
  ORDERS ||--o{ ORDER_STOCK_MOVEMENTS : cambia
  INGREDIENTS ||--o{ ORDER_STOCK_MOVEMENTS : ingrediente
  STOCK_MOVEMENTS ||--o| ORDER_STOCK_MOVEMENTS : enlaza
  ORDERS ||--o{ ORDER_AUDIT_EVENTS : registra
  STAFF_USERS ||--o{ ORDER_AUDIT_EVENTS : actor
  BRANCHES ||--o{ ORDERS : atiende
  CASH_SHIFTS ||--o{ ORDERS : agrupa
  BRANCHES ||--o{ CASH_SHIFTS : turno
  STAFF_USERS ||--o{ CASH_SHIFTS : abre
  CASH_SHIFTS ||--o{ CASH_SHIFT_EVENTS : audita
  BRANCHES ||--o{ EXPENSES : registra
  STAFF_USERS ||--o{ EXPENSES : autor
  EXPENSES ||--o{ EXPENSE_AUDIT_EVENTS : audita
```

`inventory_balances` suma cantidades por ingrediente en su unidad base. `branch_inventory_balances` agrupa esas cantidades por sucursal e ingrediente. `loyalty_balances` conserva el saldo histórico de puntos; `loyalty_available_balances` suma los sellos de caja y de pedidos en línea, resta los canjes confirmados y es la vista que usa la aplicación. `schema_migrations` registra cada archivo aplicado. Las presentaciones, sabores y toppings se distinguen por `builder_options.kind`. El catálogo existente sirve el precio activo desde `products.price_cents`, y `product_price_history` conserva su vigencia. Las imágenes de portada y galería guardan URL, texto alternativo y dimensiones.

## Transacciones de ventas

El esquema protege unicidad y referencias. El servicio de caja aplica este flujo en transacciones de escritura de Turso. La ruta de demostración usa descuentos de caja, acredita un punto al cliente ficticio y conserva el contrato para canjes y promociones. Consulta la [guía de caja](pos.md) para reproducir la prueba.

1. **Crear pedido.** Validar el rol activo de cajero o administrador. Buscar primero `checkout_key` para hacer el reintento idempotente. Recalcular desde el catálogo los precios, los descuentos aplicables, el IVA vigente y las recetas. Guardar la copia del detalle y referencias de recetas. Comprobar que el subtotal coincide con sus líneas y que el descuento coincide con las promociones aplicadas.
2. **Confirmar pago simulado.** Leer el pedido dentro de la transacción y comprobar que sigue pendiente. Un intento rechazado registra su propia clave sin modificar inventario ni facturación. Para uno aprobado, comprobar existencias y saldo de puntos dentro de la misma transacción antes de insertar los movimientos. Insertar intento y pago, registrar consumos por ingrediente, acreditar o canjear puntos, actualizar el pedido a pagado y registrar auditoría. Guardar únicamente método y resultado simulados. Los códigos de cliente y las referencias de autenticación del personal son identificadores opacos.
3. **Asignar factura.** En la misma transacción que confirma la venta, actualizar la fila de la serie con `UPDATE invoice_series SET next_number = next_number + 1 WHERE code = ? RETURNING next_number - 1 AS number` e insertar la factura. Si falla cualquier paso, revertir también la asignación. Usar la factura ya emitida cuando se repita una venta completada. El esquema impide repetir número por serie y emitir una segunda factura para el mismo pedido.
4. **Anular.** Validar el administrador y la clave idempotente. Insertar una fila de anulación sin borrar factura, pago ni pedido. Registrar movimientos de inventario con signo contrario y una reversión con delta opuesto por cada entrada de puntos. Actualizar el estado a anulado y añadir el evento de auditoría en la misma transacción. La numeración emitida se conserva.

Los importes se expresan en USD y en centavos enteros. Para un pedido, se redondea una sola vez el IVA sobre el subtotal menos descuentos. La tasa se guarda en puntos básicos junto con la referencia a su vigencia. El servicio debe evitar intervalos históricos solapados al cambiar el IVA o el precio de un producto y actualizar dicho precio actual dentro de la misma transacción. Una promoción sin filas en `promotion_products` aplica al pedido según las reglas del servicio. Los puntos se validan contra el saldo en la transacción de canje y solo se aplica un canje por pedido. Para cumplir la recompensa de fidelización mostrada en la landing, la política prevista puede acreditar un punto por compra válida y exigir diez puntos para el helado; las recompensas se configuran en `loyalty_rewards`.

## Cuentas de cliente y fidelización

La migración `006_customer_accounts.sql` agrega tres tablas aditivas:

- `customer_accounts`: una fila por cuenta, con correo único `COLLATE NOCASE`, nombre visible, hash `scrypt` y fecha del último acceso. La cuenta se enlaza a `customers` y conserva `account_code` como código de membresía.
- `customer_sessions`: token hash SHA-256, cliente, creación y vencimiento. La cookie HttpOnly contiene el token, nunca el identificador del cliente. El índice por cliente y vencimiento permite limpiar sesiones caducadas.
- `customer_login_attempts`: correo e IP seudonimizados con SHA-256, resultado y fecha. El servicio bloquea temporalmente tras cinco fallos por correo o veinte por IP en quince minutos.
- `customer_registration_attempts`: intentos de alta por correo e IP seudonimizados. La migración `009_registration_limits.sql` limita los registros por IP en una ventana de quince minutos.

La fidelización reutiliza `loyalty_entries` y sus índices únicos. Una venta pagada inserta un solo `earn` de 1 sello. Un pago rechazado no llega a pedido pagado. La anulación inserta un `reverse` con el delta opuesto. El saldo disponible se lee de `loyalty_available_balances`.

## Canje de recompensas

La migración `007_loyalty_redemption.sql` agrega `loyalty_redemption_requests`, `loyalty_redemptions`, `loyalty_redemption_movements` y `loyalty_redemption_audit`, además de `branch_id` en `stock_movements`, la vista `branch_inventory_balances` y la vista `loyalty_available_balances`.

- Una solicitud pendiente no descuenta sellos ni inventario.
- La confirmación es una única transacción: verifica saldo, recompensa, acceso del cajero a la sucursal, receta y existencias; inserta el canje, los movimientos negativos de inventario, la auditoría y actualiza la solicitud.
- Los índices únicos impiden dos solicitudes pendientes del mismo cliente, dos canjes de la misma solicitud y dos entregas con la misma clave de confirmación.
- El canje no crea pagos ni facturas ficticias; se registra como movimiento promocional de demostración.
- La guía completa está en [Canje real de recompensas](redemption.md).

## Checkout público

La migración `008_public_checkout.sql` agrega:

- `public_orders`: pedido, código, cliente o invitado, sucursal, modalidad, estado, pago simulado y totales.
- `public_order_items` y `public_order_item_recipes`: detalle copiado y recetas para el consumo de inventario.
- `public_order_payments`: pago simulado separado de las tablas de caja.
- `public_order_stock_movements`: enlace entre el pedido y los movimientos de inventario de consumo o restauración.
- `public_order_events`: historial de estados y pago.

La creación deja el pedido en `pending` sin descontar inventario. La confirmación en caja valida la sucursal, comprueba existencias y consume la receta. La cancelación de un pedido confirmado restaura los movimientos. La guía completa está en [Checkout público](checkout.md).

La migración `010_public_order_loyalty.sql` agrega `public_order_loyalty_entries` para acreditar un sello por pedido confirmado de un cliente registrado y revertirlo al cancelar. La vista `loyalty_available_balances` suma los sellos de caja, los sellos de pedidos en línea y resta los canjes confirmados.

## Sucursales, turnos y finanzas

La migración `011_branch_sales.sql` agrega `orders.branch_id` con índice por sucursal. Las ventas existentes se asignan a Local 1, la única sucursal que operaba la caja antes de esta fase; esa atribución histórica es una aproximación y no permite reconstruir ventas de Local 2. El servicio de caja valida la sucursal con `canUseBranch`, guarda la atribución en el pedido y descuenta inventario de `branch_inventory_balances`. Los pedidos públicos mantienen su propia tabla y no generan una venta de caja paralela.

La migración `012_shifts_expenses.sql` agrega:

- `cash_shifts`: turno por sucursal y personal, fondo inicial, efectivo esperado, efectivo contado, diferencia, estado y auditoría de cierre. Un índice único parcial impide dos turnos abiertos para la misma combinación.
- `cash_shift_events`: eventos `opened` y `closed` con clave idempotente.
- `orders.shift_id`: enlace opcional entre una venta y el turno abierto.
- `expenses`: gasto administrativo con categoría, descripción, importe, método, fecha y anulación lógica.
- `expense_audit_events`: eventos `created` y `voided` con clave idempotente.

Los turnos calculan el efectivo esperado con las ventas en efectivo enlazadas al turno y los gastos en efectivo creados durante su vigencia. Los gastos anulados no se borran ni afectan el resultado activo. Las consultas financieras solo incluyen sucursales activas de la organización del administrador. Consulta la [guía financiera](finance.md).

## Operaciones v2 y administración

Las migraciones `014` a `020` son aditivas:

- `014_customer_identity.sql`: digest HMAC de cédula, índice único y bitácora de consultas por personal.
- `015_admin_catalog_inventory.sql`: historial de productos, comprobantes de entrada, mínimos por ingrediente y sucursal y vista de alertas.
- `016_operations_v2.sql`: índices para el dashboard y tablas `inventory_writeoffs` e `inventory_transfers`. La transferencia enlaza dos movimientos de inventario y la merma uno negativo; ambas conservan clave idempotente, actor y motivo.
- `017_staff_sessions.sql`: sesiones de personal revocables (hash del token, vencimiento y revocación) y límite de intentos de acceso por IP seudonimizada.
- `018_category_admin.sql`: historial de cambios de categorías.
- `019_staff_accounts.sql`: cuentas individuales de personal (correo y usuario únicos, hash scrypt, nombre, último acceso), intentos por identificador y auditoría de creación/cambio/desactivación.
- `020_demo_environment.sql`: tabla `environment_markers`; la marca `profile=demo-isolated` es obligatoria para habilitar demos automáticas en una base aislada.

El migrador reconoce migraciones renombradas mediante comprobaciones de estructura declaradas en `db/migrations/reconcile.mjs`. Si la estructura está completa pero el nombre no está registrado, reconcilia el nombre; si está parcial, falla con detalle. No se ignora ningún error SQL de forma global. El separador de sentencias respeta punto y coma dentro de comentarios, cadenas e identificadores. `npm run test:migrations` cubre base limpia, historial antiguo, nombres nuevos, migración interrumpida, esquema incompatible e idempotencia.

## Reproducción y verificación

Configura `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` de una base de demostración con permisos de escritura. En Vercel configura las variables privadas del entorno correspondiente. Ejecuta desde PowerShell:

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run db:verify
```

El migrador ejecuta en un lote de escritura cada archivo SQL y su registro de aplicación. Usa un único proceso migrador por base. El seed usa claves reservadas `demo-*` y omite los conflictos con datos ya sembrados. La prueba usa una transacción de escritura con identificadores únicos. Revierte las ventas ficticias de prueba y comprueba desde otra consulta que no dejaron filas.

### Resultados con las migraciones 004 a 012

- Migraciones registradas `001` a `012` en la base de demostración integrada.
- 57 tablas y 4 vistas, incluidas las tablas de sucursales, cuentas de cliente, canje de recompensas, checkout público, límites de registro, fidelización de pedidos en línea, turnos de caja y gastos auditados.
- `PRAGMA foreign_key_check` devolvió 0 violaciones.
- El seed dejó una cuenta ficticia (`cliente@demo.rosinelda`), una recompensa de diez sellos, existencias iniciales para Local 1 y Local 2 y la asignación de caja de demostración.
- La verificación rechazó 25 operaciones inválidas, entre ellas correo de cliente duplicado, sesión duplicada, intento de registro duplicado, turno abierto duplicado, gasto duplicado, solicitud pendiente duplicada, canje duplicado, IVA incoherente, pagos duplicados y anulaciones repetidas.

### Resultados de las tres primeras migraciones en Turso Cloud

- Migraciones registradas `001_initial.sql`, `002_sales.sql` y `003_promotions_loyalty_audit.sql`.
- 31 tablas, incluida `schema_migrations`, y 2 vistas. `PRAGMA foreign_key_check` devolvió 0 violaciones.
- El seed ejecutado dos veces dejó 1 producto destacado, 6 opciones, 7 recetas, 9 relaciones receta–ingrediente, 1 precio histórico y 6 movimientos de apertura.
- Copa, vainilla y chispas devolvieron 325 centavos y 3 recetas.
- Turso rechazó 17 operaciones inválidas, incluidas referencias inexistentes, montos fraccionarios, IVA incoherente, pagos y facturas duplicados, canjes repetidos y una segunda anulación.
- La serie de prueba asignó 1 y 2. La comprobación posterior al rollback devolvió 0 filas de la transacción de prueba.
