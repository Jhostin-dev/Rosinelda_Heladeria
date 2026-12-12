# Contrato de inventario

`/admin/inventario` usa `branch_inventory_status` para los saldos por sucursal y el mínimo configurado. Sin configuración, el umbral es 100 g o 5 en las demás unidades. La existencia se calcula con `stock_movements`. Las escrituras requieren la migración `015_admin_catalog_inventory.sql` y las operaciones nuevas, `016_operations_v2.sql`.

## Escrituras

`POST /api/admin/inventario` recibe FormData y devuelve `{ "ok": true }` al confirmar. El actor es el administrador autenticado. La sucursal debe estar activa y pertenecer a su organización, verificada dentro de la transacción. En una transferencia se validan origen y destino.

| Campo | Entrada `receive` | Mínimo `minimum` | Merma `waste` | Transferencia `transfer` |
| --- | --- | --- | --- | --- |
| `branch`, `ingredient` | IDs matriculados | IDs matriculados | IDs matriculados | Origen matriculado |
| `toBranch` | No aplica | No aplica | No aplica | Destino distinto y autorizado |
| `unit` | Unidad canónica | Unidad canónica | Unidad canónica | Unidad canónica |
| `amount` | Entero 1–100 000 000 | Entero 0–100 000 000 | Entero 1–100 000 000 | Entero 1–100 000 000 |
| `reason` | Texto de 3–200 caracteres | No aplica | Motivo de 3–200 caracteres | Motivo de 3–200 caracteres |
| `key` | UUID único por operación | No aplica | UUID único | UUID único |

Para reintentar conserve la clave y los valores. La clave repetida con datos idénticos confirma la misma operación; si difieren o pertenece a otro tipo de operación, devuelve 409. Las claves y los actores quedan vinculados a `inventory_receipts`, `inventory_writeoffs` o `inventory_transfers`.

La merma inserta un movimiento negativo y exige stock suficiente. La transferencia inserta dos movimientos en la misma transacción (salida y entrada), con clave idempotente y auditoría de origen, destino y actor. Ninguna de las dos operaciones permite stock negativo.

Todos los saldos incluyen entradas y salidas, y las recetas se aplican en la transacción de venta o canje correspondiente.

Los errores siguen `{ "error": "mensaje" }`: 400 para validación, 401 sesión requerida, 403 rol/sucursal inválidos, 404 categoría o recurso inexistente, 409 duplicado conflictivo o stock insuficiente, 413 cuerpo demasiado grande y 503 cuando no puede confirmarse. Durante una incertidumbre de red, conservar la clave. Mostrar cero como agotado y un valor positivo que no supera el mínimo como stock bajo.

## Categorías

`POST /api/admin/categorias` recibe FormData con `action=create` y `name`, o `action=toggle`, `id` y `active=0|1`. Solo administración puede escribir. El nombre se normaliza y se compara sin distinguir mayúsculas ni acentos; duplicarlo devuelve 409. Desactivar una categoría retira sus productos de caja y catálogo, pero no borra productos ni historial. Cada cambio se registra en `admin_category_changes`.

## Pendientes

Los costos de insumos, la reposición sugerida basada en historial y las transferencias programadas requieren datos y decisiones adicionales. No se publican márgenes mientras no existan costos registrados.
