# Canje real de recompensas

## Objetivo

Completar el Club Rosinelda con un canje que no sea una pantalla simulada. La solicitud nace en la cuenta del cliente, la confirma un cajero autorizado y la operación descuenta inventario, consume sellos y deja auditoría dentro de Turso.

## Regla

- Diez sellos equivalen a una recompensa.
- La recompensa se define en `loyalty_rewards` y apunta a un producto con receta real.
- En la demostración se usa `demo-recompensa-helado`: 10 sellos y la Copa Rosinelda.
- No cualquier producto puede canjearse: solo las recompensas activas del catálogo.

## Flujo del cliente

1. Inicia sesión.
2. Abre `/mis-recompensas`.
3. Consulta sellos, recompensas y sucursales activas.
4. Selecciona una recompensa disponible y una sucursal.
5. Solicita el canje con una clave idempotente.
6. Recibe un código `REC-XXXXXXXX`.
7. Consulta el estado: pendiente, canjeada o cancelada.
8. Puede cancelar una solicitud mientras siga pendiente.

La solicitud no descuenta sellos ni inventario. Solo la confirmación en caja produce el canje.

## Flujo del cajero

1. Abre una sesión de caja.
2. En `/caja`, panel **Canje de recompensas**, escribe el código.
3. El servidor verifica que el cajero tenga acceso a la sucursal de la solicitud.
4. El panel muestra cliente, código de membresía, recompensa, sucursal y sellos disponibles.
5. El cajero confirma con una clave de idempotencia.
6. La transacción verifica saldo, recompensa, receta y stock.
7. Se inserta el canje, se descuentan los ingredientes del inventario de la sucursal y se consume la recompensa.
8. La solicitud pasa a `confirmed`.

## Modelo de datos

La migración `007_loyalty_redemption.sql` agrega:

| Objeto | Propósito |
| --- | --- |
| `loyalty_redemption_requests` | Solicitud del cliente, código, recompensa, sucursal y estado. Un índice único parcial impide dos solicitudes pendientes para el mismo cliente. |
| `loyalty_redemptions` | Confirmación única por solicitud, con clave de confirmación, cajero y sucursal. |
| `loyalty_redemption_movements` | Ingredientes y movimientos de inventario consumidos por el canje. |
| `loyalty_redemption_audit` | Eventos `requested`, `cancelled` y `confirmed`, con actor y clave. |
| `branch_inventory_balances` | Vista de existencias por sucursal e ingrediente. |
| `loyalty_available_balances` | Sellos ganados menos sellos consumidos por canjes confirmados. |

`stock_movements` incorpora `branch_id`. Los movimientos heredados se asignan a Local 1 en la migración; el seed agrega existencias iniciales para Local 2. La caja ya atribuye ventas e inventario a la sucursal autorizada con `orders.branch_id`.

## Garantías transaccionales

La confirmación se ejecuta en una única transacción de escritura:

1. Bloquea y lee la solicitud pendiente.
2. Verifica recompensa activa, costo y sucursal.
3. Verifica acceso del cajero a la sucursal.
4. Recalcula el saldo disponible dentro de la transacción.
5. Lee la receta real del producto.
6. Comprueba existencias en `branch_inventory_balances`.
7. Inserta un único `loyalty_redemptions` por `request_id` y por `confirmation_key`.
8. Inserta movimientos negativos con motivo `loyalty_redemption`.
9. Actualiza la solicitud a confirmada.
10. Inserta la auditoría.
11. Hace commit.

Si falla cualquier paso, se revierte todo. Los índices únicos impiden dos entregas para la misma solicitud y dos canjes con la misma clave. Una confirmación repetida con la misma clave devuelve el canje existente; una clave distinta sobre una solicitud ya confirmada recibe 409.

## Contabilidad

El canje no crea un pago de cero dólares ni una factura ficticia. Se registra como movimiento promocional de demostración:

- no altera `payments`, `payment_attempts` ni `invoices`;
- descuenta inventario con `stock_movements.reason = 'loyalty_redemption'`;
- consume sellos en la vista de saldo disponible;
- conserva el historial en las tablas de canje y auditoría.

## API

### Cliente

- `GET /api/cuenta/recompensas`: sellos, recompensas, sucursales y solicitudes.
- `POST /api/cuenta/recompensas`: `request` o `cancel`.

### Caja

- `GET /api/caja/recompensas?codigo=REC-XXXXXXXX`: consulta de la solicitud.
- `POST /api/caja/recompensas`: `confirm` con `code` y `key`.

Ambas rutas validan sesión, origen, `Content-Type` y tamaño. La caja valida la sucursal de la solicitud, no solo el local heredado.

## Pruebas

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run test:redemption -- --demo http://localhost:3000
```

`scripts/test-redemption.mjs` verifica:

- cliente sin sellos;
- cliente con diez sellos;
- solicitud pendiente y código;
- cancelación;
- cajero sin permiso para la sucursal;
- confirmación por cajero autorizado;
- idempotencia de la confirmación;
- rechazo del doble canje;
- descuento exacto de inventario;
- consumo de sellos;
- auditoría `requested`, `cancelled` y `confirmed`;
- stock insuficiente sin movimientos ni canje;
- aislamiento entre clientes;
- rollback de la operación fallida.

La prueba limpia la cuenta y las solicitudes de `recompensa.prueba@demo.rosinelda` al inicio y al final.

## Capturas

- [Solicitud y tarjeta en escritorio](capturas/recompensas-cliente.webp)
- [Solicitud en móvil](capturas/recompensas-cliente-movil.webp)
- [Confirmación en caja](capturas/recompensas-caja.webp)

## Pendientes

- Administración visual del catálogo de recompensas; por ahora se configura en la base y el seed.
- Los turnos de caja y reportes financieros se documentan en la [guía financiera](finance.md).
- El checkout público y el seguimiento están implementados en `/checkout`, `/mis-pedidos` y `/pedido/[code]`; consulta la [guía de checkout](checkout.md).
- Las capturas de canje se pueden generar con `REDEMPTION_SCREENSHOTS_DIR`.
