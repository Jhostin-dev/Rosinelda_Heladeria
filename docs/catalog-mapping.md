# Mapeo de categorías del catálogo oficial

Corrección del catálogo: cada producto queda en la categoría que le corresponde según su nombre en el material (`FOTOS DE PRODUCTO/fotografias exportadas/` y `VIDEO PRODUCTOS/`).

## Categorías

| Categoría (id) | Productos |
| --- | --- |
| Copas (`copas`) | Copa Rosinelda, Copa Tropical, Copa Amor, Copa Mix, Copa Payaso, Copa Frisky |
| Especialidades (`especialidades`) | Banana Split, Fresas con crema, Duraznos con crema, Ensalada de frutas |
| Frozen y Granizados (`frozen-granizados`) | Frozen de sabores, Granizados de sabores, Granizado natural |
| Helados (`helados`) | Helados de palo |
| Sanduches (`sanduches`) | Sanduches |
| Waffles y Crepes (`waffles-crepes`) | Waffles, Crepes |
| Desayunos (`desayunos`) | Desayuno |
| Café y Bebidas (`cafe-bebidas`) | Afogato, Late frío, Mocaccino |

## Correcciones aplicadas

- **Sanduches** ya no está en «Helados»: ahora es su propia categoría.
- **Crepes** y **Waffles** ya no están en una categoría genérica: ahora en «Waffles y Crepes».
- **Desayuno** es su propia categoría.
- Las bebidas de café (Afogato, Late frío, Mocaccino) están en «Café y Bebidas».
- **Producto demo oculto del público**: la consulta del catálogo filtra `is_demo = 0`. El demo sigue en la base (para caja y pruebas internas), marcado como interno, y no aparece en `/catalogo`, la landing ni el detalle público.
- **Sin tarjetas vacías**: los 20 productos con fotografía usan su foto real optimizada (WebP). `Mocaccino` (sin foto en el material) usa un **placeholder premium de marca** generado programáticamente (colores oficiales + ícono de café), documentado como pendiente de foto real.

## Origen de las imágenes

- `public/images/catalog/*.webp`: fotografías reales de `C:\Users\jhost\Downloads\Hakathoon Heladeria\FOTOS DE PRODUCTO\fotografias exportadas\`, redimensionadas a 1280 px y convertidas a WebP. Los originales se conservan fuera del repositorio.
- `public/images/catalog/mocaccino.webp`: placeholder de marca generado por script (no es una fotografía). Sustituir por la foto real del cliente.

## Datos pendientes de validación con el cliente

- Precios (ningún material los documenta) → `price_cents = 0`, `purchasable = 0` («Precio por confirmar», «Próximamente disponible»).
- Recetas e ingredientes por producto.
- Ortografía exacta: «Afogato»/«Affogato», «Late frío»/«Latte frío», «Sanduches»/«Sánduches».
- Fotografía real del «Mocaccino».
