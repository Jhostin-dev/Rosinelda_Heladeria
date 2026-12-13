# Plantilla de datos oficiales

Archivo: [`official-product-data-template.csv`](./official-product-data-template.csv)

No contiene precios ni recetas. El propietario debe completar una fila por producto/ingrediente con datos confirmados por escrito.

| Columna | Uso |
| --- | --- |
| `product_id` | ID estable del producto, o vacío si se creará desde administración |
| `product_name` | Nombre comercial confirmado |
| `category` | Categoría oficial |
| `price_usd` | Precio oficial en USD, con dos decimales; vacío si sigue pendiente |
| `ingredient_id` | ID del insumo |
| `ingredient_name` | Nombre del insumo |
| `quantity_per_unit` | Cantidad entera consumida por unidad vendida |
| `unit` | Unidad canónica del ingrediente (`g`, `unidad`, etc.) |
| `availability` | `available` o `pending` |
| `notes` | Fuente de confirmación, vigencia o aclaración |

Reglas:

- No cargar precios supuestos.
- No marcar `purchasable` mientras `price_usd` esté vacío.
- No modificar precios históricos: cada cambio de precio genera una nueva vigencia.
- Validar cantidades y unidades con el inventario antes de cargar.
- Los productos oficiales actuales están visibles pero no comprables hasta completar esta plantilla.
- La carga debe ejecutarse primero en una base aislada y revisarse con el propietario antes de producción.
