# Checkout público y pedidos de clientes

## Objetivo

Permitir que un cliente registrado o un invitado realice un pedido desde la tienda pública, elija sucursal y vea el seguimiento, sin pasar manualmente por la caja.

## Recorrido

1. Cliente registrado o invitado agrega productos al carrito.
2. En `/carrito` pulsa **Continuar al checkout**.
3. En `/checkout` revisa el carrito, elige sucursal, modalidad y pago simulado.
4. Confirma el pedido y recibe un código `PED-XXXXXXXX`.
5. El pedido queda **pendiente de confirmación**.
6. La caja lo gestiona en `/caja/pedidos`.
7. El cliente consulta el estado en `/mis-pedidos` o en `/pedido/[code]`.

## Estados y transiciones

| Estado | Significado |
| --- | --- |
| `pending` | Solicitud creada, pendiente de confirmación. |
| `confirmed` | Caja confirmó el pedido y consumió inventario. |
| `preparing` | En preparación. |
| `ready` | Listo para retirar o entregar. |
| `delivered` | Entregado. |
| `cancelled` | Cancelado; si estaba confirmado, el inventario se restauró. |

El servidor aplica este orden:

- `pending → confirmed`
- `confirmed → preparing`
- `preparing → ready`
- `ready → delivered`
- `pending|confirmed|preparing|ready → cancelled`

Un cliente no puede cambiar el estado. La caja valida la transición y la sucursal autorizada en cada operación.

## Precios e IVA

- El checkout no confía en el precio guardado en el carrito.
- Vuelve a consultar productos, categorías activas, opciones del constructor, recetas y precios actuales.
- El carrito y el checkout usan la tasa vigente de `tax_rates` (15 % en el seed). `CART_TAX_BPS` queda como respaldo para una base sin configuración.
- El cliente envía `expectedTotal`; si el total recalculado cambió, el servidor rechaza la confirmación con 409.
- Los importes se guardan en centavos enteros.

## Inventario

- La creación del pedido comprueba existencias en la sucursal, pero **no las descuenta**.
- La confirmación en caja comprueba nuevamente y consume los ingredientes de la receta en una transacción.
- Cada consumo queda enlazado en `public_order_stock_movements`.
- La cancelación de un pedido confirmado inserta movimientos contrarios y cambia `inventory_state` a `released`.
- Un pedido entregado no se puede cancelar.
- Los pedidos públicos se gestionan en `/caja/pedidos`; no se vuelven a descontar al pasar por el checkout de caja.

## Fidelización

- Cuando la caja confirma un pedido de un cliente registrado, se acredita **un sello** en `public_order_loyalty_entries`.
- El sello aparece en `/mis-recompensas` como “Compra en línea”.
- La cancelación de un pedido confirmado inserta la reversión del sello.
- Un pedido de invitado no genera sello.
- La vista `loyalty_available_balances` suma los sellos de caja, los de pedidos en línea y resta los canjes confirmados.
- La migración `010_public_order_loyalty.sql` agrega esta integración.

## Identidad

- Cliente registrado: se usa la sesión del servidor. El navegador no envía `customer_id`.
- Invitado: nombre obligatorio y correo opcional. Los datos son ficticios en la demostración.
- `/mis-pedidos` filtra por el cliente de la sesión.
- `/pedido/[code]` es un seguimiento por código para el invitado; el código es el identificador de acceso al seguimiento.

## Pago y comprobante

- `card` registra un pago simulado autorizado en `public_order_payments`.
- `cash` queda como pago al retirar.
- No se integran pasarelas ni se solicitan datos reales de tarjeta.
- El pedido muestra un **comprobante interno de demostración**. No es una factura tributaria del SRI ni crea un pago en las tablas de caja.

## Idempotencia y duplicados

- `public_orders.order_key` es único.
- Repetir la misma solicitud devuelve el pedido existente.
- El carrito se elimina dentro de la misma transacción en la primera creación.
- La confirmación de caja es atómica y consume inventario una sola vez.

## API

### Cliente

- `POST /api/pedidos`: crea un pedido desde el carrito de la cookie.
- `GET /pedido/[code]`: seguimiento por código.

### Caja

- `GET /api/caja/pedidos`: pedidos de las sucursales autorizadas.
- `POST /api/caja/pedidos/[id]`: `confirm`, `preparing`, `ready`, `delivered` o `cancel`.

## Pruebas

```powershell
npm.cmd run test:checkout -- --demo http://localhost:3000
```

La prueba verifica:

- precio recalculado al alterar el carrito;
- sucursal sin existencias;
- pedido registrado;
- pedido invitado;
- idempotencia del pedido;
- confirmación y transiciones;
- consumo de inventario;
- sello acreditado al confirmar un pedido registrado;
- reversión del sello al cancelar;
- aislamiento de cajero por sucursal;
- cancelación de pedido confirmado con restauración;
- historial del cliente y aislamiento entre clientes;
- checkout desde la interfaz;
- panel de caja;
- seguimiento móvil.

Limpia la cuenta `checkout.prueba@demo.rosinelda`, el invitado `invitado.checkout@demo.rosinelda`, sus pedidos, carritos y movimientos.

## Pendientes

- Notificaciones al cliente.
- Entrega a domicilio real; en la demostración es una modalidad declarativa.
- Facturación tributaria; el comprobante es interno.
- Integración de pagos reales, prohibida por las bases de la competencia.
- La caja atribuye ventas e inventario por sucursal; los pedidos en línea ya guardan su sucursal.
