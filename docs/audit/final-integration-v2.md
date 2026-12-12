# Integración final de Rosinelda Smart V2

La rama parte de `509e0ae` en `main` e integra [PR #30](https://github.com/Jhostin-dev/Rosinelda_Heladeria/pull/30) y [PR #31](https://github.com/Jhostin-dev/Rosinelda_Heladeria/pull/31) conservando sus commits. La reconciliación del [PR #28](https://github.com/Jhostin-dev/Rosinelda_Heladeria/pull/28) ya está incluida en la ascendencia del #30. El PR de integración puede revisarse con los tres cambios juntos.

## Resolución

- **Caja.** Búsqueda por nombre o categoría y selector sobre el catálogo autorizado. Se conservan el atajo de teclado, el diseño para tableta, los objetivos táctiles y la confirmación de membresía.
- **Administración.** Semana, comparación, actividad y gráficos del #30 conviven con los filtros y la navegación móvil del #31. El texto de comparación mantiene el color de lectura de la tarjeta oscura.
- **Constructor.** Se conservan el fundido breve, movimiento reducido, capas, cálculos y carrito.
- **Sesiones.** Las páginas protegidas leen la cookie por solicitud incluso cuando el build se ejecutó sin variables privadas. Se conserva la validación de sesión del servidor, incluidos permisos y revocación. Caja actualiza el catálogo tras autenticarse antes de refrescar la navegación.
- **Base de datos.** Siguen incluidas las migraciones 016–018 y la reconciliación del historial. Las credenciales privadas de Turso y los códigos de personal deben configurarse en el entorno del servidor.

## Reproducción

En una base **Turso de demostración aislada** con el seed, configurar las variables privadas descritas en el README. Ejecutar `npm run db:migrate` solo contra esa base para esta revisión. En una terminal, iniciar el build local con `npm run build` y `npm run start`. En otra, ejecutar:

```sh
npm run lint
npm run typecheck
npm test
npm run db:verify-fresh
npm run test:migrations
npm run check:client-secrets
npm run test:admin -- --demo http://127.0.0.1:3000
npm run test:pos -- --demo http://127.0.0.1:3000
npm run test:security -- --demo http://127.0.0.1:3000
npm run test:staff -- http://127.0.0.1:3000
npm run test:integration -- --demo http://127.0.0.1:3000
npm run test:builder-ui -- http://127.0.0.1:3000
npm run test:builder-photo -- http://127.0.0.1:3000
node scripts/test-v2-ui.mjs http://127.0.0.1:3000
```

Playwright requiere un navegador instalado. La suite V2 admite `V2_SCREENSHOTS_DIR` para guardar la evidencia. Las suites de operaciones escriben fixtures en la base de demostración.

## Evidencia visual

| Caja a 768 px | Administración a 390 px | Constructor a 390 px |
| --- | --- | --- |
| ![Caja con filtro y venta activa](./integration-v2/caja-768.webp) | ![Dashboard con filtros y métricas](./integration-v2/dashboard-390.webp) | ![Constructor fotográfico en móvil](./integration-v2/constructor-390.png) |

## Verificación posterior a la integración

La integración se revisó sobre `main` en `f67c0ad` (PR #32) usando la base Turso aislada `rosinelda-ops-demo`, sin tocar producción.

| Comando | Resultado |
| --- | --- |
| `lint`, `typecheck`, `test`, `build` | Pasan; 24 pruebas unitarias. |
| `db:verify-fresh`, `test:migrations` | Pasan; 18 migraciones, 0 violaciones FK y 7/7 escenarios. |
| `check:client-secrets` | Pasa; 97 archivos revisados y 0 valores privados expuestos. |
| `test:admin` | Pasa; dashboard, categorías, inventario, mermas, transferencias e idempotencia. |
| `test:pos` | Pasa; búsqueda, filtro de categoría, pagos, factura, anulación y concurrencia. |
| `test:finance` | Pasa; turnos, gastos, reportes y exportaciones. |
| `test:security` | Pasa; origen, sesiones revocables, límites de acceso y encabezados. |
| `test:integration` | Pasa; catálogo, constructor, recetas, carrito e IVA. |
| `test:checkout`, `test:customer`, `test:redemption`, `test:branches`, `test:staff`, `test:catalog` | Pasan. |
| `test:builder-ui`, `test:builder-photo` | Pasan; teclado, movimiento reducido, capas fotográficas y carrito. |
| `test:v2-ui` | Pasa; 32 vistas a 390, 768, 1024 y 1440 px, sin desbordes, imágenes rotas ni errores de consola. Comprueba caja táctil a 768 px, dashboard a 390 px, constructor a 390 px y un único landmark principal. |

Las suites que escriben inventario se ejecutaron secuencialmente sobre la base aislada. `test:v2-ui` quedó disponible como script reproducible y admite `V2_SCREENSHOTS_DIR` para guardar capturas.


