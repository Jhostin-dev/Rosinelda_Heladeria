# Rosinelda Smart

[![CI](https://github.com/Jhostin-dev/Rosinelda_Heladeria/actions/workflows/ci.yml/badge.svg)](https://github.com/Jhostin-dev/Rosinelda_Heladeria/actions/workflows/ci.yml)

Página pública y tienda inicial de La Rosinelda, heladería de Ibarra, Ecuador. El catálogo, el constructor y el carrito consultan Turso Cloud desde el servidor de Next.js.

## Ejecutar en PowerShell

Con Node.js 22 o superior, desde la raíz del repositorio:

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
```

Completa `.env.local` con las variables de una base remota de Turso. Las mismas variables se configuran en **Project Settings → Environment Variables** de Vercel. Usa una base de demostración para Preview y las pruebas, y una base separada para Producción.

| Variable privada | Valor |
| --- | --- |
| `TURSO_DATABASE_URL` | URL de Turso Cloud, como `libsql://nombre-organizacion.turso.io`. |
| `TURSO_AUTH_TOKEN` | Token de esa base, con permisos de escritura para el carrito y para los comandos de administración que se ejecuten con él. |
| `CART_TAX_BPS` | Respaldo de IVA en puntos básicos para una base sin `tax_rates`. La tienda y la caja usan la tasa vigente de `tax_rates`; el seed configura 15 %. |

Aplica las migraciones a cada entorno antes de habilitar la tienda. Ejecuta el seed únicamente contra la base de demostración. El migrador reconcilia nombres de migraciones renombradas solo cuando verifica que la estructura está completa; si está parcial, falla sin continuar. `npm run test:migrations` verifica base limpia, historial antiguo, migración interrumpida, esquema incompatible e idempotencia.

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run db:verify
npm.cmd run test:migrations
npm.cmd run dev
```

Abre la URL que imprima Next.js, normalmente [http://localhost:3000](http://localhost:3000). La aplicación usa Turso Cloud también cuando Next.js se ejecuta en tu equipo. Sin las variables de Turso puede mostrar la landing y los estados vacíos, y rechaza las escrituras del carrito.

## Catálogo oficial

Tras aplicar las migraciones, importa el catálogo real de La Rosinelda (idempotente y no destructivo) sobre la base de demostración:

```powershell
npm.cmd run import:catalog -- --yes
npm.cmd run test:catalog
```

Publica 21 productos visibles en 8 categorías (Copas, Especialidades, Frozen y Granizados, Helados, Sanduches, Waffles y Crepes, Desayunos y Café y Bebidas) con fotografía real optimizada. El producto de demostración queda oculto del público (`is_demo = 0`). Como el material de marca no documenta precios, los productos se muestran con «Precio por confirmar» y no son comprables hasta validar el precio. El mapeo de categorías y los pendientes están en [docs/catalog-mapping.md](docs/catalog-mapping.md).

## Integración continua

El flujo [`.github/workflows/ci.yml`](.github/workflows/ci.yml) se ejecuta en cada Pull Request hacia `main` y en cada push a `main`. Comprueba:

- instalación reproducible con `npm ci`;
- ESLint;
- TypeScript;
- pruebas unitarias;
- verificación de migraciones y seed (`db:verify-fresh` y `test:migrations`);
- build de producción.

Usa permisos mínimos (`contents: read`), no recibe secretos y no se conecta a Turso. Las páginas muestran estados vacíos cuando faltan las variables privadas, por lo que el build de CI no necesita la base remota.

Las pruebas de integración (`test:branches`, `test:customer`, `test:pos`, `test:finance`, `test:admin`, `test:security`, `test:checkout`, `test:redemption`, `test:staff`, `test:builder-ui`, `test:builder-photo`, `test:v2-ui`, `test:login`, `test:login-presentation`, `test:integration`, `test:migrations` y `db:verify`) requieren una base de demostración aislada, cuentas demo configuradas y Playwright. `test:migrations` y `db:verify-fresh` usan SQLite en memoria y sí pueden ejecutarse en CI. El resto no se ejecuta en CI ni contra la base compartida de la aplicación. El proyecto no tiene un formateador separado; ESLint es la comprobación de estilo disponible.

## Probar el flujo

1. Abre `/catalogo` y agrega la Copa Rosinelda de demostración.
2. En `/constructor`, elige **Copa → Vainilla → Chispas**, cantidad **1**. El subtotal de esa combinación en el seed es **USD 3,25**.
3. Agrégala y abre `/carrito`. El subtotal de los dos ítems es **USD 7,75**, antes del IVA configurado. Cambia la cantidad, elimina un ítem y recarga para comprobar que el carrito se conserva en la misma sesión.

```powershell
npm.cmd run env:check
npm.cmd run lint
npm.cmd run build
npm.cmd run typecheck
npm.cmd run test:integration -- --demo http://localhost:3000
```

Para la prueba de integración, deja el servidor activo en otra terminal y verifica que la aplicación y la prueba apunten a la misma base de demostración. También puedes indicar la URL HTTPS de un Preview accesible. La prueba comprueba las recetas guardadas, rechaza opciones inválidas y verifica que los importes enviados por el navegador no alteren el precio del servidor.

## Acceso unificado

`/iniciar-sesion` es una sola entrada para los tres espacios. La cabecera pública muestra **Iniciar sesión** y el pie enlaza **Acceso del personal**. El usuario escribe correo o usuario y contraseña; el servidor determina el rol y redirige:

| Rol real | Destino |
| --- | --- |
| Cliente | `/mi-cuenta` o `next` interno |
| Cajero | `/caja` |
| Administrador | `/admin` |

No hay selector de rol en el formulario principal ni parámetros que concedan privilegios. El administrador puede abrir caja desde la navegación autorizada; el cajero no puede abrir `/admin`.

El personal usa **cuentas individuales** (`staff_accounts`) con usuario, correo, contraseña scrypt, rol, sucursales, estado y último acceso. Se crean desde `/admin/empleados` o con el aprovisionamiento privado `npm run provision:staff`. Los códigos antiguos siguen disponibles durante la transición y se retiran con `STAFF_CODE_LOGIN=0` cuando las cuentas estén verificadas.

Las demos de «Explora Rosinelda Smart» solo se habilitan con `DEMO_UNIFIED_LOGIN=1`, host Turso aislado, la marca `environment_markers.profile=demo-isolated` en la base y credenciales privadas `DEMO_*`; cajero y administrador requieren además `DEMO_STAFF_LOGIN=1`. En la base comercial aparecen como **No disponible**. El contrato completo está en [autenticación y demos](docs/contracts/auth.md) y la prueba en `npm run test:login -- --demo http://127.0.0.1:3000`.

[Acceso en escritorio](docs/capturas/acceso-unificado/acceso-1440.png) · [Tableta](docs/capturas/acceso-unificado/acceso-768.png) · [Móvil](docs/capturas/acceso-unificado/acceso-390.png) · [Demos en móvil](docs/capturas/acceso-unificado/acceso-demos-390.png)

## Club Rosinelda y cuentas de cliente

Rutas:

- `/registro` crea una cuenta ficticia y entrega un código de membresía.
- `/iniciar-sesion` abre una sesión con correo y contraseña.
- `/mi-cuenta` resume el perfil, los sellos y las compras recientes.
- `/mis-pedidos` muestra el historial y el detalle de cada compra.
- `/mis-recompensas` presenta la tarjeta digital, las recompensas y los movimientos de sellos.

En la caja, el cajero elige **Cliente del club**, consulta el código y ve los sellos antes de cobrar. Una venta pagada suma un sello; una anulación lo revierte junto con el inventario. Diez sellos equivalen a una recompensa.

### Canje real de recompensas

- El cliente solicita el premio en `/mis-recompensas`, elige la sucursal y recibe un código `REC-XXXXXXXX`.
- La solicitud queda **pendiente**; no descuenta sellos por sí sola.
- El cajero busca el código en el panel **Canje de recompensas** de `/caja`, verifica al cliente y confirma.
- La confirmación descuenta la receta completa del inventario de la sucursal, consume los sellos una sola vez y registra la auditoría.
- No se crea un pago aprobado de cero dólares ni una factura ficticia. El canje es un movimiento promocional separado.
- La migración `007_loyalty_redemption.sql` agrega las tablas de solicitud, canje, movimientos y auditoría, además de la vista de inventario por sucursal.

Cuenta de demostración del cliente (solo base de demostración): se configura con `DEMO_CLIENT_EMAIL` y `DEMO_CLIENT_PASSWORD`; el seed crea el código de membresía `DEMO-CLIENTE`. No se incluyen contraseñas en el repositorio.

Con el servidor activo y las cuentas demo configuradas:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:customer -- --demo http://localhost:3000
npm.cmd run test:redemption -- --demo http://localhost:3000
npm.cmd run test:checkout -- --demo http://localhost:3000
npm.cmd run test:finance -- --demo http://localhost:3000
```

La prueba de clientes elimina al inicio y al final únicamente los datos de `cliente.prueba@demo.rosinelda`, y recorre registro, sesión, venta por cajero, factura, inventario, historial, recompensas, anulación por administración, aislamiento entre clientes y vista móvil. La prueba de canje usa `recompensa.prueba@demo.rosinelda`, verifica solicitud, cancelación, aislamiento de sucursal, confirmación por cajero, idempotencia, doble canje, stock insuficiente y rollback. Consulta la [guía de cuentas y fidelización](docs/customers.md) y la [guía de canje](docs/redemption.md).

## Checkout público y pedidos

- `/checkout` reutiliza el carrito, vuelve a validar precios y recetas en el servidor y permite comprar como cliente registrado o invitado.
- El cliente elige sucursal, retiro o entrega y pago simulado. Recibe un código `PED-XXXXXXXX`.
- `/pedido/[code]` muestra el seguimiento por código.
- `/caja/pedidos` permite a la caja confirmar, preparar, entregar o cancelar pedidos de sus sucursales autorizadas.
- `/caja/cocina` presenta el mismo flujo como tablero por estado (pendiente, por preparar, en preparación y listo), con actualización manual y automática cada 30 segundos. Las transiciones se validan en el servidor.
- La creación del pedido no descuenta inventario; la confirmación en caja lo consume una sola vez. La cancelación de un pedido confirmado lo restaura.
- Un pedido confirmado de un cliente registrado suma un sello; la cancelación lo revierte. Los invitados no acumulan sellos.
- La migración `008_public_checkout.sql` agrega las tablas de pedidos, ítems, recetas, pagos simulados, movimientos y eventos. `010_public_order_loyalty.sql` integra la fidelización de pedidos en línea.

La prueba de checkout recorre pedido registrado, invitado, precio recalculado, stock insuficiente, idempotencia, transiciones, aislamiento de sucursal, cancelación con restauración, panel de caja y móvil. Consulta la [guía de checkout](docs/checkout.md).

[Mi cuenta en escritorio](docs/capturas/clientes-escritorio.webp) · [Mi cuenta en móvil](docs/capturas/clientes-movil.webp)

[Checkout confirmado](docs/capturas/checkout-confirmacion.webp) · [Pedidos del cliente](docs/capturas/checkout-mis-pedidos.webp) · [Panel de caja](docs/capturas/checkout-pedidos-caja.webp) · [Seguimiento móvil](docs/capturas/checkout-seguimiento-movil.webp)

[Canje en escritorio](docs/capturas/recompensas-cliente.webp) · [Canje en móvil](docs/capturas/recompensas-cliente-movil.webp) · [Confirmación en caja](docs/capturas/recompensas-caja.webp)

## Finanzas, sucursales y turnos de caja

- `/caja` permite elegir una sucursal autorizada. Cada venta guarda `orders.branch_id`, descuenta inventario de esa sucursal y usa su propio dashboard de facturas.
- `/caja/turno` abre y cierra turnos con fondo inicial, efectivo esperado y efectivo contado. El cierre registra la diferencia y queda auditado.
- `/admin/finanzas` es exclusivo de administración. Reúne ventas de caja y pedidos en línea válidos, IVA, descuentos, anulaciones, gastos, turnos, comparación Local 1/Local 2 y resúmenes diarios y mensuales.
- Los gastos son administrativos, se limitan a una sucursal y se anulan con motivo. Nunca se borran: `expense_audit_events` conserva creación y anulación.
- La exportación CSV y PDF se genera en `/api/finanzas/export`. Son reportes administrativos de demostración y no una declaración oficial al SRI.
- Las migraciones `011_branch_sales.sql` y `012_shifts_expenses.sql` agregan la atribución de ventas, los turnos y los gastos auditados.

```powershell
npm.cmd run test:finance -- --demo http://localhost:3000
```

La prueba de finanzas verifica permisos, aislamiento por sucursal, apertura y cierre de turno, venta en Local 2, gasto en efectivo, efectivo esperado, diferencia, anulaciones auditadas, exportación CSV/PDF, ausencia de duplicación con pedidos públicos y la interfaz administrativa. Consulta la [guía financiera](docs/finance.md).

## Resumen operativo

`/admin` reúne el estado del negocio con filtros de hoy, ayer, semana, últimos siete días, mes actual y rango personalizado, además de sucursal. El servidor valida el rol y el acceso a la sucursal. El resumen muestra ventas cobradas, comparación con el período anterior, ticket promedio, ventas por hora y categoría, medios de pago, pedidos por estado y atención actual, productos más vendidos y no disponibles por insumos, gastos por categoría, turnos, diferencias de caja, inventario, canjes, tiempo medio de preparación y actividad reciente. El efectivo web pendiente se informa separado de los cobros confirmados. El contrato está en [resumen administrativo](docs/contracts/admin-dashboard.md).

[Reporte en escritorio](docs/capturas/finanzas-escritorio.png) · [Reporte en móvil](docs/capturas/finanzas-movil.png) · [Turno de caja en móvil](docs/capturas/turno-caja-movil.png)

## Prueba visual del constructor

Con Turso Cloud configurado y el seed de demostración aplicado, ejecuta Next.js y abre el constructor en /constructor. Con el servidor activo, usa:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:builder-ui -- http://localhost:3000
```

La prueba recorre el flujo desde la landing y verifica capas SVG, teclado, movimiento reducido, subtotal y carrito real. Las ilustraciones se asignan por ID o nombre. La combinación, los precios y las recetas se consultan en Turso.

El constructor incluye un **modo experimental con capas fotográficas** (selector «Foto / Clásico» en la vista previa). Documentación, mapeo de recursos y limitaciones en [docs/constructor-foto.md](docs/constructor-foto.md).

[Escritorio](docs/capturas/constructor-escritorio.webp) · [Móvil](docs/capturas/constructor-movil.webp) · [Cono de fresa](docs/capturas/constructor-cono-fresa.webp)

## Estructura e integración

- `app/` contiene la landing, `/catalogo`, `/constructor`, `/carrito`, `/caja` y las páginas de cuenta del club.
- `lib/db/` crea el cliente remoto. Las credenciales se leen exclusivamente en el servidor y en los scripts administrativos.
- `db/migrations/` contiene migraciones SQL ordenadas por versión. La tabla `schema_migrations` registra su aplicación. `db/demo.sql` inserta datos ficticios de forma idempotente con conflictos ignorados.
- `lib/catalog.ts`, `lib/builder/` y `lib/cart/` consultan disponibilidad y mantienen los importes en centavos enteros. El carrito guarda referencias a las recetas y un precio por ítem validado en el servidor.
- `lib/customers/` implementa cuentas, sesiones en Turso, contraseñas con scrypt, consultas de pedidos y fidelización. La caja resuelve el cliente por su código de membresía dentro de la transacción de venta.
- `lib/loyalty/` gestiona solicitudes y confirmación de canjes. Las tablas de canje y la vista `loyalty_available_balances` mantienen separados los sellos disponibles de los canjeados.
- `lib/public-orders/` registra pedidos públicos, reprecios del carrito, transiciones de estado y consumo/restauración de inventario. `/caja/pedidos` usa una sesión de personal y valida la sucursal.
- `stock_movements.branch_id` y `branch_inventory_balances` permiten verificar existencias por sucursal para el canje y para las ventas de caja. `orders.branch_id` atribuye cada cobro a la sucursal autorizada y `orders.shift_id` lo enlaza al turno abierto.
- `lib/finance/` combina ventas de caja, pedidos en línea, gastos y turnos en reportes administrativos. `lib/cash/` abre y cierra turnos con auditoría e idempotencia.
- `components/brand-logo.tsx` presenta el SVG oficial de La Rosinelda. El recurso se reemplaza en `public/images/rosinelda-logo.svg`.
- `product_images.src` acepta imágenes locales bajo `/images/` o URLs públicas de Vercel Blob. La administración de imágenes sigue pendiente.

Consulta el [esquema y el mapa de relaciones](docs/database.md) para reproducir las migraciones, ver los resultados de Turso y revisar el diseño de las transacciones de venta.

La tienda pública conserva el catálogo, el constructor y el carrito. Para las ventas presenciales, consulta la [guía de caja, pagos simulados y facturas internas](docs/pos.md) y la [guía de finanzas y turnos](docs/finance.md).

[Captura de escritorio](docs/capturas/fase2-escritorio.webp) · [Captura móvil](docs/capturas/fase2-movil.webp)

## Despliegue en Vercel

La aplicación está preparada para Vercel + Turso Cloud + Vercel Blob. El build no ejecuta migraciones ni escribe en producción.

- Configura las variables privadas por entorno: Turso, códigos de caja y, opcionalmente, Vercel Blob.
- No uses `NEXT_PUBLIC_` para secretos.
- Aplica migraciones manualmente contra staging.
- Revisa la [guía de despliegue](docs/deployment.md) para variables, migraciones, Blob, seguridad, PWA, rendimiento y pruebas de humo.
- Para una Preview aislada con Turso y Vercel, sigue la [guía de Preview y auditoría final](docs/preview.md).

```powershell
npm.cmd run env:check
```

La aplicación envía encabezados de seguridad, no expone el header de Next.js y aplica límites de intentos en login y registro de clientes. El acceso del personal usa sesiones persistidas y revocables en Turso, con cookie HttpOnly, duración de cuatro horas y límite de diez fallos por IP cada quince minutos.

## Lanzamiento

- [Estado actual y auditoría](./docs/release/current-state.md)
- [Operación comercial: roles, caja y cocina](./docs/release/commercial-operations.md)
- [Preparación de producción](./docs/release/production-readiness.md)
- [Runbook de despliegue](./docs/release/deployment-runbook.md)
- [Entorno de demostración](./docs/release/demo-environment.md)
- [Informe E2E](./docs/release/final-e2e-report.md)
- [Cumplimiento VibeThon](./docs/release/vibethon-compliance.md)
- [Guion del pitch](./docs/release/pitch-script.md)
- [Plantilla de datos oficiales](./docs/release/official-product-data-template.md)

Comprobación de solo lectura de una base autorizada: `npm run release:check`.

## Identidad visual

La aplicación utiliza el SVG oficial, las siete variables de color de la guía y Open Sans Variable servido con el sitio.

[Comparación en escritorio](docs/capturas/marca-antes-despues-desktop.webp) · [Comparación en móvil](docs/capturas/marca-antes-despues-mobile.webp)

## Sucursales y permisos

Consulta la [guía de sucursales](docs/branches.md) para revisar el plan por PR, la asignación de personal y la prueba de aislamiento contra Turso.

## Panel del personal

El administrador y el cajero entran por `/iniciar-sesion` con su cuenta individual (correo o usuario y contraseña). El servidor determina el rol y abre `/admin` o `/caja`. Los códigos `POS_ADMIN_CODE`/`POS_CASHIER_CODE` son legado de la transición; se desactivan con `STAFF_CODE_LOGIN=0`. Las cuentas del Club usan la misma entrada y conservan su sesión separada.

| Ruta | Cajero | Administrador |
| --- | --- | --- |
| `/caja`, `/caja/pedidos`, `/caja/cocina`, `/caja/turno`, `/caja/canjes` | Sucursales activas asignadas | Sucursales activas de su organización |
| `/caja/ventas`, `/caja/facturas`, `/caja/facturas/[id]` | Consulta en sucursales asignadas | Consulta y anulación autorizada desde el detalle |
| `/sucursales` | Consulta sus asignaciones | Gestiona sucursales y asignaciones disponibles |
| `/admin`, `/admin/finanzas`, `/admin/inventario`, `/admin/productos`, `/admin/empleados` | Acceso restringido | Operación, catálogo, inventario y cuentas de personal |

Ventas del día usa la hora de Ecuador continental. Las anulaciones se cuentan por la fecha de la anulación. El historial muestra las facturas más recientes de la sucursal elegida. La búsqueda exacta permite abrir facturas anteriores de las sucursales autorizadas.

> En el detalle de cada factura, elige **Ticket 58 mm**, **Ticket 80 mm** o **A4**. Activa el tamaño de papel correspondiente en el controlador de impresión y desactiva los encabezados y pies del navegador si están habilitados. La factura es un comprobante interno de la demostración.

Inventario muestra el saldo calculado por ingredientes, el umbral de alerta (100 g o 5 para las demás unidades), las mermas y transferencias recientes y los últimos 25 movimientos por sucursal. Cada local puede registrar entradas idempotentes, configurar mínimos, declarar mermas con motivo y transferir existencias a otro local autorizado; todas las escrituras se validan en el servidor y quedan auditadas.

Para comprobar el panel, inicia el servidor conectado a una base Turso de demostración con facturas ficticias ya emitidas y ejecuta `npm run test:staff -- http://127.0.0.1:3000`. El escenario comprueba permisos, navegación, anchura de los PDF y disposición móvil. `STAFF_SCREENSHOTS_DIR` guarda capturas y `STAFF_BASELINE_URL` permite capturar la versión anterior usando las credenciales de demostración.

[Cuentas de personal](docs/capturas/empleados/empleados-1440.png) · [Cuentas de personal en móvil](docs/capturas/empleados/empleados-390.png)

## Operaciones de administración

Consulta el [panel de productos e inventario](docs/admin-catalog-inventory.md) para preparar las migraciones, fotos y pruebas.
