# Cuentas de cliente y Club Rosinelda

## Contexto

Esta etapa parte de `main` (`5a2065c`) y no modifica la carpeta de trabajo de la fase de sucursales. La migración `006_customer_accounts.sql` es aditiva: crea tres tablas nuevas y no altera ni elimina filas existentes. El objetivo es conectar la experiencia pública con la caja real, manteniendo la fidelización dentro de Turso.

## Alcance entregado

- Registro e inicio de sesión con correo y contraseña ficticios.
- Sesiones persistidas en Turso y cookie HttpOnly.
- Perfil del cliente con nombre, correo, fecha de alta y código de membresía.
- Historial de compras y detalle de cada compra, con validación de titularidad en el servidor.
- Tarjeta digital del club con sellos reales, recompensas disponibles y movimientos.
- Búsqueda de un cliente por código de membresía en la caja.
- Venta asociada al cliente desde `/caja`, con un sello por compra pagada.
- Anulación que revierte inventario y sellos dentro de la misma transacción existente.

## Modelo de datos

| Tabla | Propósito |
| --- | --- |
| `customer_accounts` | Credenciales y perfil: correo único sin distinción de mayúsculas, nombre, hash de contraseña y último acceso. |
| `customer_sessions` | Sesiones del cliente. Solo se guarda el hash SHA-256 del token; el token llega al navegador en una cookie HttpOnly. |
| `customer_login_attempts` | Intentos de acceso con correo e IP seudonimizados, usados para limitar fuerza bruta. |

Las cuentas se apoyan en la tabla `customers` ya existente. `account_code` sigue siendo el identificador visible del club; la migración no cambia su formato. `loyalty_entries` y `orders` conservan la integridad que ya validaba el esquema.

```mermaid
erDiagram
  CUSTOMERS ||--o| CUSTOMER_ACCOUNTS : credenciales
  CUSTOMERS ||--o{ CUSTOMER_SESSIONS : sesiones
  CUSTOMERS ||--o{ ORDERS : compras
  ORDERS ||--o{ LOYALTY_ENTRIES : sellos
```

## Seguridad

- Contraseñas con `scrypt` (N=16384, r=8, p=1), sal aleatoria de 16 bytes y comparación de tiempo constante.
- Token de sesión de 32 bytes aleatorios. En la base se guarda únicamente su hash; la cookie es `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` en HTTPS o Vercel.
- Las rutas `POST` validan origen, `Content-Type`, tamaño y sesión. El cliente nunca envía su identificador para autorizar una consulta.
- El detalle de una compra se consulta con `WHERE o.id=? AND o.customer_id=?`; otra cuenta recibe 404.
- Límite de intentos: 5 fallos por correo o 20 por IP en 15 minutos. Los correos e IP se guardan hasheados.
- La búsqueda de caja exige una sesión de personal activa. Devuelve nombre, código, sellos y recompensas, sin datos de contacto.

## Fidelización

1. La caja resuelve el cliente por `account_code` dentro de la transacción de venta.
2. Una venta pagada inserta un `loyalty_entries` de tipo `earn` con 1 sello. El índice único impide duplicarlo.
3. Un pago rechazado no crea pedido pagado, sello ni factura.
4. La anulación inserta una entrada `reverse` con el delta opuesto. El saldo se lee de `loyalty_balances`.
5. Diez sellos equivalen a una recompensa. El seed registra `demo-recompensa-helado` (10 sellos, Copa Rosinelda).

El canje en línea no se implementó porque exige una transacción de pedido, pago, factura, inventario y canje que debe integrarse con la fase de caja por sucursal. La pantalla de recompensas indica que el canje se valida en caja y muestra el código de membresía para el personal.

## Reproducir y probar

Con Turso Cloud configurado, `POS_ADMIN_CODE` y `POS_CASHIER_CODE` de demostración y Next.js activo:

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run db:verify
npm.cmd run dev
```

En otra terminal:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:customer -- --demo http://localhost:3000
```

La prueba usa la cuenta fija `cliente.prueba@demo.rosinelda`, la elimina al inicio y al final, y verifica:

- rutas protegidas sin sesión;
- registro, cierre y reapertura de sesión;
- rechazo de correos duplicados y contraseñas incorrectas;
- código de membresía y búsqueda en caja;
- venta real por el cajero con pago simulado, factura, inventario y sello;
- anulación por administración con reversión de inventario y sellos;
- historial, detalle, tarjeta y movimientos;
- aislamiento entre dos clientes;
- diseño móvil a 390 px sin desbordamiento horizontal.

Si defines `CUSTOMER_SCREENSHOTS_DIR`, la prueba guarda capturas de escritorio y móvil. Las capturas de referencia están en [escritorio](capturas/clientes-escritorio.webp) y [móvil](capturas/clientes-movil.webp).

## Cuenta de demostración

- Correo: `cliente@demo.rosinelda`
- Contraseña: `Rosinelda2026!`
- Código: `DEMO-CLIENTE`

Son datos ficticios y solo existen en la base de demostración. No deben reutilizarse en producción.

## Pendientes y dependencias

- Canje transaccional de recompensas en caja.
- Checkout público desde `/carrito` y seguimiento de pedidos en línea, que depende de la asociación de pedidos a sucursales de la fase B.
- Edición de perfil y recuperación de contraseña.
- Asociación automática de las ventas heredadas al local cuando se integre la fase B.
- La rama toca `lib/pos/sales.ts` y `lib/pos/model.ts` de forma aditiva para aceptar `customerCode`; conviene rebasar después de integrar la fase de sucursales.

## Resultados verificables

- `npm run lint`: sin errores.
- `npm run typecheck`: sin errores.
- `npm run build`: compilación correcta con las rutas `/registro`, `/iniciar-sesion`, `/mi-cuenta`, `/mis-pedidos`, `/mis-pedidos/[id]` y `/mis-recompensas`.
- `npm run test`: 11 pruebas unitarias aprobadas, incluidas las de contraseña y validaciones.
- `npm run db:verify`: 41 tablas, 2 vistas, 0 violaciones de claves foráneas y 20 restricciones inválidas rechazadas.
- `npm run test:customer -- --demo http://localhost:3000`: recorrido completo aprobado contra Turso Cloud.
