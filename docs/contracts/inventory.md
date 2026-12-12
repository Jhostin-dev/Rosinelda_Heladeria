# Contrato de inventario

`/admin/inventario` usa `branch_inventory_status` para los saldos por sucursal y el mínimo configurado. Sin configuración, el umbral es 100 g o 5 en las demás unidades. La existencia se calcula con `stock_movements`. El servicio administrativo y la vista requieren la migración `014_admin_catalog_inventory.sql` del PR #23.

## Escrituras

`POST /api/admin/inventario` recibe FormData y devuelve `{ "ok": true }` al confirmar. El actor es el administrador autenticado. La sucursal debe estar activa y pertenecer a su organización, verificada dentro de la transacción.

| Campo | Entrada `receive` | Mínimo `minimum` |
| --- | --- | --- |
| `branch`, `ingredient` | IDs matriculados | IDs matriculados |
| `unit` | Igual a la unidad canónica del ingrediente | Igual a la unidad canónica del ingrediente |
| `amount` | Entero 1–100 000 000 | Entero 0–100 000 000 |
| `reason` | Texto de 3–200 caracteres | No aplica |
| `key` | UUID único por operación | No aplica |

Para reintentar una entrada conserva la clave y los valores. La clave repetida con datos idénticos confirma la misma recepción; si difieren devuelve 409. Las claves y los actores quedan vinculados al movimiento mediante `inventory_receipts`. Todos los saldos incluyen entradas y salidas, y las recetas se aplican en la transacción de venta o canje correspondiente.

Los errores siguen `{ "error": "mensaje" }`; 400 para validación, 401 sesión requerida, 403 rol/sucursal inválidos, 409 duplicado conflictivo, 413 cuerpo demasiado grande y 503 cuando no puede confirmarse. Durante una incertidumbre de red, conservar la clave. Mostrar cero como agotado y un valor positivo que no supera el mínimo como stock bajo. Las transferencias futuras deben escribir origen y destino de forma atómica y auditable, junto con una clave de idempotencia.
