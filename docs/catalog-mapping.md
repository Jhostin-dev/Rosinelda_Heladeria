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
- **21 imágenes verificables**: 20 fotografías originales y un fotograma del video oficial del Mocaccino.

## Origen de las imágenes

- `public/images/catalog/*.webp`: fotografías reales de `C:\Users\jhost\Downloads\Hakathoon Heladeria\FOTOS DE PRODUCTO\fotografias exportadas\`, redimensionadas a 1280 px y convertidas a WebP. Los originales se conservan fuera del repositorio.
- `public/images/catalog/mocaccino.webp`: fotograma a 0,25 s de `VIDEO PRODUCTOS/video individuales horizontal/mocaccino.mp4`, antes de que aparezca el rótulo. Se exportó a WebP en 1280 × 719 px y conserva la URL registrada en el catálogo.

## Revisión del material entregado

- Las fotografías exportadas identifican 20 productos. Los artes y los videos aportan contexto visual y tomas alternativas. El video individual del Mocaccino confirma el producto adicional.
- Los dos PDF de branding son copias idénticas. El documento describe la marca y sus aplicaciones gráficas. Las piezas PNG y la fuente comercial corresponden a recursos de marca.
- Los archivos con prefijo `._` son archivos auxiliares de macOS. Los anuncios, montajes y tomas alternativas no se cuentan como productos adicionales.
- Para completar la ficha comercial se necesita una lista validada de precios, presentaciones, tamaños, disponibilidad e ingredientes. El SQL oficial conserva los precios ya registrados cuando se vuelve a ejecutar.

## Datos pendientes de validación con el cliente

- Precios (ningún material los documenta) → `price_cents = 0`, `purchasable = 0` («Precio por confirmar», «Próximamente disponible»).
- Recetas e ingredientes por producto.
- Ortografía exacta: «Afogato»/«Affogato», «Late frío»/«Latte frío», «Sanduches»/«Sánduches».
