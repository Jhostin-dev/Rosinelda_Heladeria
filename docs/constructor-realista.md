# Constructor de helados — vista realista (experimento reversible)

## Qué cambia

La página `/constructor` mantiene **dos modos de vista previa** que comparten exactamente los mismos datos y reglas de negocio:

| Modo | Componente | Descripción |
| --- | --- | --- |
| **Realista** (predeterminado) | `RealisticIceCream` | Reutiliza las mismas capas SVG y añade una pasada de iluminación: sombra difusa, brillo especular, oclusión ambiental y luz de borde. |
| **Clásico** | `IceCreamSvg` | La vista SVG original, intacta. |

El cambio es **únicamente visual**. Precios, recetas, toppings, cantidades, IVA, inventario y carrito se calculan con el mismo código en ambos modos. El subtotal permanece visible en todo momento.

## Cómo cambiar de modo

En la vista previa hay un selector **«Realista / Clásico»** (esquina superior derecha). Al elegir «Clásico» se restaura el SVG original.

## Cómo volver a la versión anterior (a nivel de código)

La versión SVG original **no se elimina**. Para que «Clásico» vuelva a ser el modo por defecto, basta con cambiar el estado inicial en `components/shop/builder.tsx`:

```tsx
const [viewMode, setViewMode] = useState<BuilderViewMode>("classic");
```

Para descartar por completo la vista realista, elimina `components/shop/builder-art/realistic-ice-cream.tsx` y restaura `components/shop/builder-preview.tsx` y `components/shop/builder.tsx` a su estado anterior (el componente clásico sigue importándose igual).

## Por qué no se usan fotografías reales

La opción prioritaria del reto (composición 2D con imágenes realistas y fondos transparentes) requiere **capas fotográficas transparentes** de vasos, conos, bolas, salsas y toppings. El material entregado (`Hakathoon Heladeria`) solo incluye **fotografías de platos completos**, no componentes aislados transparentes. Para no inventar ingredientes ni presentar combinaciones inexistentes, la vista realista se implementa como una mejora de iluminación sobre el SVG existente, y queda lista para incorporar capas fotográficas reales cuando el cliente las proporcione.

## Verificación

- `npm run typecheck`, `npm run lint` y `npm run build` pasan.
- `npm run test:builder-ui -- http://localhost:3000` recorre el flujo completo (copa/cono, sabores, toppings, teclado, movimiento reducido, subtotal y carrito) con la vista realista por defecto.
- Comparativa de capturas en [`docs/capturas/constructor-comparativa/`](capturas/constructor-comparativa/).
