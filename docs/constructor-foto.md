# Constructor fotográfico — recuperación y corrección

Continuación del trabajo de Codex sobre el constructor con capas fotográficas (PR #22 `feat/photoreal-builder`). Se recuperó el trabajo no confirmado del worktree `builder-photoreal-fix` y se continuó en la rama `feat/builder-photo-final`.

## Qué se recuperó

Del worktree de Codex (`C:\Users\jhost\.codex\worktrees\builder-photoreal-fix\Rosinelda_Heladeria`), con cambios sin confirmar:

- `components/shop/builder-art/photo-builder.tsx` — compositor reescrito.
- `components/shop/builder-preview.tsx` — clase `builder-stage-photo`.
- `app/constructor/builder.css` — fondo y tamaño del escenario.
- Recursos nuevos: `chocolate-chips.webp` (fragmentos de chocolate), `strawberry-drizzle.webp` (salsa de fresa), `counter.webp` (fondo de mostrador).

Esos cambios se conservaron intactos y se copiaron a la rama nueva.

## Correcciones aplicadas (sobre lo recuperado)

- **`data-topping` unificado**: Codex usaba `data-photo-topping`, lo que rompía la prueba de regresión `test:builder-ui`; se restauró a `data-topping` para que base, sabor y coberturas sigan siendo verificables por igual.

## Técnica de composición

`photo-builder.tsx` compone el helado en un `viewBox` fijo (`0 0 420 380`) con capas fotográficas:

1. **Sombra de piso** (gradiente radial) sobre la superficie.
2. **Fondo de mostrador** (`counter.webp` en `builder.css`).
3. **Recipiente** (cono o vaso) según la presentación.
4. **Bola de helado** según el sabor.
5. **Coberturas enmascaradas a la silueta de la bola** (máscara `scoop-mask`), para que no floten fuera.
6. **Sombra de contacto** (trazado difuminado) entre la bola y el recipiente.
7. **Oclusión**: se vuelve a pintar el borde delantero del recipiente (recorte `lip`) **sobre** el borde inferior de la bola, de modo que la bola queda físicamente asentada y no suspendida.

La corrección de la «bola flotante» se logra con la **oclusión** (paso 7) y la **sombra de contacto** (paso 6). Existen composiciones distintas para **cono** y **vaso** (posición, escala, recorte del borde y sombra), no un ajuste universal.

### Coberturas reales

| Topping (Turso) | Recurso | Cómo se pinta |
| --- | --- | --- |
| Chispas | `chocolate-chips.webp` | 19 fragmentos recortados con `clipPath` distribuidos sobre la bola |
| Salsa de fresa | `strawberry-drizzle.webp` | recorte del goteo (`drizzleOutline`) aplicado sobre la bola |
| Salsa de chocolate | `sauce-chocolate.webp` | capa directa (disponible, sin opción activa en el seed) |
| Trozos | `topping-cookie.webp` | capa directa (disponible, sin opción activa en el seed) |

Al desmarcar un topping, su capa desaparece de inmediato. No se sustituye un ingrediente faltante por otro.

## Reglas de negocio

Precios, IVA, recetas, carrito, inventario, pagos, pedidos, fidelización, caja y facturas no cambian. El botón de agregar al carrito funciona igual en modo foto y clásico. El SVG original se conserva como respaldo (selector «Foto / Clásico»).

## Pruebas

- `test:builder-ui` — flujo completo (copa/cono, sabores, toppings, teclado, movimiento reducido, subtotal, carrito) con el modo foto por defecto.
- `test:builder-photo` — nueva regresión del modo foto: cambio real de imagen de base y sabor, oclusión del cono, coberturas que aparecen/desaparecen y carrito.

## Limitaciones

1. **Recursos ilustrativos generados por IA**, no fotos oficiales (así lo indica el paquete).
2. **Verificación visual pendiente**: este agente no puede inspeccionar imágenes; la confirmación final de que no hay bolas flotantes ni desalineaciones corresponde al revisor humano sobre las capturas en `docs/capturas/constructor-final/`.
3. Las posiciones/recortes (`scene`, `chipShapes`, `drizzleOutline`, `pieces`) están calibrados a mano; si se observan desviaciones, se ajustan en `photo-builder.tsx`.
