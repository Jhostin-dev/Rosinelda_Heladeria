# Constructor con capas fotográficas (experimental)

Versión experimental del preview de `/constructor` que compone el helado con **capas fotográficas PNG/WebP con transparencia**, en lugar de dibujarlo con SVG. Es un configurador visual: la base (recipiente) va detrás, la bola de helado encima y las coberturas arriba, en un mismo encuadre.

## Cómo se compone el preview

`components/shop/builder-art/photo-builder.tsx` renderiza un SVG con `<image>` superpuestos en un `viewBox` fijo (`0 0 360 440`), lo que garantiza el **mismo encuadre/cámara** al cambiar opciones:

1. Sombra ambiental sobre la superficie.
2. **Base** (cono o vaso) al fondo.
3. **Logotipo auténtico** sobre el vaso (el recurso del vaso trae un logo generado no oficial).
4. **Bola de helado** según el sabor.
5. **Coberturas** encima.

Al cambiar sabor cambia la **imagen de la bola** (no solo el color); al cambiar presentación cambia el recipiente; al elegir cobertura aparece su capa.

## Mapeo de recursos → opciones de Turso

Los recursos están en `public/images/builder/` (recortados a su contenido y convertidos a WebP con alfa). Origen: `C:\Users\jhost\Documents\rosinelda_assets_constructor` (paquete proporcionado por el cliente).

| Opción (Turso) | Recurso |
| --- | --- |
| Copa | `base-cup.webp` |
| Cono | `base-cone.webp` |
| Vainilla | `scoop-vanilla.webp` |
| Chocolate | `scoop-chocolate.webp` |
| Fresa | `scoop-strawberry.webp` |
| Chispas | ⚠️ **sin foto** → fallback SVG |
| Salsa de fresa | ⚠️ **sin foto** → fallback SVG |

Las coberturas de demostración (Chispas, Salsa de fresa) **no tienen recurso fotográfico** en este lote. Se renderizan con el SVG clásico como **fallback visible y etiquetado**, sin sustituir por otro ingrediente (no se usa caramelo/galleta como si fueran chispas o salsa de fresa).

## Cómo volver al SVG clásico

En la vista previa hay un selector **«Foto / Clásico»** (esquina superior derecha). «Clásico» restaura el SVG original, que permanece intacto.

## Limitaciones conocidas (pendientes de validación visual)

1. **Los recursos son ilustrativos generados por IA, no fotos oficiales** de La Rosinelda (así lo indica el `README.md` del paquete). No se declara el modo como fotorrealista hasta aprobación visual del cliente.
2. **Posiciones/escasas calibradas a mano**: los valores de `layout` (cone/cup) en `photo-builder.tsx` son una primera estimación; si el cliente ve desalineaciones, se ajustan ahí.
3. **Faltan fotografías** de «chispas» (sprinkles) y «salsa de fresa» para representar las coberturas con foto. Se solicitan al cliente.
4. **Logo del vaso**: el PNG del vaso trae un logo generado; se superpone el SVG auténtico (`/images/rosinelda-logo.svg`) en una posición aproximada.

## Reglas de negocio intactas

Precios, IVA, carrito, inventario, recetas y validaciones no cambian: el cambio es solo la capa de presentación. El subtotal permanece visible y el flujo de agregar al carrito usa la misma lógica que el modo clásico.

## Verificación

- `test:builder-ui` recorre copa/cono, 3 sabores, toppings, teclado, movimiento reducido, subtotal y carrito con el modo foto por defecto.
- Capturas de 3 combinaciones (escritorio y móvil) y comparativa con el SVG clásico en `docs/capturas/constructor-foto/`.
