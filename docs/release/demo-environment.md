# Entorno de demostración aislado

## Estado actual

Existe una base Turso de demostración local/aislada, `rosinelda-ops-demo`, usada para todas las pruebas E2E. **No es una Preview de Vercel** y no está conectada a la base comercial.

| Elemento | Estado |
| --- | --- |
| URL de Preview | No creada en esta entrega |
| Base | `rosinelda-ops-demo` (aislada) |
| Migraciones | 001–020 |
| Marca demo | `environment_markers.profile=demo-isolated` |
| Cuentas de personal | Administrador y cajero ficticios aprovisionados |
| Datos | Productos de prueba, catálogo oficial importado, inventario, ventas y fixtures de las suites |
| Producción | Sin marca demo; demos deshabilitadas |

## Condiciones de habilitación

Los botones «Probar como cliente/cajero/administrador» solo se habilitan si se cumplen todas:

1. `DEMO_UNIFIED_LOGIN=1`.
2. Host Turso `rosinelda-ops-demo-*` o `rosinelda-admin-demo-*`.
3. `environment_markers.profile=demo-isolated` en la base.
4. Credenciales privadas `DEMO_CLIENT_*` y `DEMO_STAFF_*`.
5. `DEMO_STAFF_LOGIN=1` para cajero/administrador.

La comprobación de la marca es una consulta a la base. Una copia de banderas a producción no habilita demos.

## Inicialización de una Preview

1. Crear una base Turso exclusiva, distinta de `rosinelda-smart-db`.
2. Aplicar migraciones 001–020 y seed de demostración.
3. Importar el catálogo de ejemplo si se desea; los precios deben estar marcados como ficticios.
4. Aprovisionar administrador y cajero con `provision:staff` y `PROVISION_DEMO_ISOLATION=1`.
5. Configurar en Vercel Preview: `TURSO_*` de la base demo, `POS_*` de demo, `DEMO_*`, `ROSINELDA_DATA_MODE=demo`, `DEMO_UNIFIED_LOGIN=1`, `DEMO_STAFF_LOGIN=1`.
6. Configurar Blob propio solo si se desea probar imágenes; nunca reutilizar el almacén comercial sin autorización.
7. Proteger la Preview con Vercel Authentication o alcance limitado.

No copiar datos personales de producción a la Preview.

## Datos ficticios

Los fixtures de las suites crean productos, insumos, clientes, ventas, facturas y pedidos identificables. El catálogo oficial importado mantiene 21 productos sin precio y no comprables. No se presentan como precios oficiales.

## Pruebas disponibles

- `npm run test:login -- --demo <url>`
- `npm run test:admin -- --demo <url>`
- `npm run test:pos -- --demo <url>`
- `npm run test:checkout -- --demo <url>`
- `npm run test:customer -- --demo <url>`
- `npm run test:redemption -- --demo <url>`
- `npm run test:finance -- --demo <url>`
- `npm run test:security -- --demo <url>`
- `npm run test:v2-ui -- <url>`

Las suites que escriben inventario deben ejecutarse secuencialmente.

## Limitaciones

- No hay URL pública de Preview en esta entrega.
- Blob no se verificó por falta de token/almacén accesible.
- Las cuentas demo y sus contraseñas no se documentan ni se versionan.
- Los datos de demostración no sustituyen una base comercial ni precios oficiales.
