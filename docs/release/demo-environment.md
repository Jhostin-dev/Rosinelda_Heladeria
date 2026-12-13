# Entorno de demostración aislado

## Estado actual

La base Turso de demostración `rosinelda-ops-demo` es la única fuente de datos de la Preview de la rama `feat/commercial-operations`. **No es la base comercial** y no comparte credenciales con Production.

| Elemento | Estado |
| --- | --- |
| URL de Preview | Preview protegida de la rama `feat/commercial-operations` |
| Base | `rosinelda-ops-demo` (aislada) |
| Migraciones | 001–021 |
| Marca demo | `environment_markers.profile=demo-isolated` |
| Cuentas de personal | Administrador, cajero y cocina ficticios aprovisionados |
| Datos | Productos de prueba, catálogo oficial importado, inventario, ventas y fixtures de las suites |
| Producción | Sin marca demo; demos deshabilitadas y variables globales separadas |

## Condiciones de habilitación

Los botones «Probar como cliente/cajero/cocina/administrador» solo se habilitan si se cumplen todas:

1. `DEMO_UNIFIED_LOGIN=1`.
2. Host Turso `rosinelda-ops-demo-*` o `rosinelda-admin-demo-*`.
3. `environment_markers.profile=demo-isolated` en la base.
4. Credenciales privadas `DEMO_CLIENT_*`, `DEMO_CASHIER_*`, `DEMO_KITCHEN_*` y `DEMO_ADMIN_*`.
5. `DEMO_STAFF_LOGIN=1` para cajero, cocina y administrador.

La comprobación de la marca es una consulta a la base. Una copia de banderas a producción no habilita demos.

## Variables de Preview por rama

Las variables de demo se configuran en Vercel con ámbito **Preview** y rama `feat/commercial-operations`, de modo que no reemplazan los valores globales de Production:

- `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` de `rosinelda-ops-demo`.
- `DEMO_UNIFIED_LOGIN=1`, `DEMO_STAFF_LOGIN=1`, `ROSINELDA_DATA_MODE=demo`.
- `DEMO_CLIENT_EMAIL/PASSWORD`, `DEMO_CASHIER_EMAIL/PASSWORD`, `DEMO_KITCHEN_EMAIL/PASSWORD`, `DEMO_ADMIN_EMAIL/PASSWORD`.
- `CUSTOMER_IDENTITY_SECRET` y `DEMO_IDENTITIES=1` para las pruebas de identificación sintética.

Las credenciales no se versionan ni se imprimen.

## Inicialización de una Preview

1. Crear una base Turso exclusiva, distinta de `rosinelda-smart-db`.
2. Aplicar migraciones 001–021 y seed de demostración.
3. Importar el catálogo de ejemplo si se desea; los precios deben estar marcados como ficticios.
4. Aprovisionar administrador, cajero y cocina con `provision:staff` y `PROVISION_DEMO_ISOLATION=1`.
5. Configurar en Vercel Preview por rama: `TURSO_*` de la base demo, `POS_*` de demo, `DEMO_*`, `ROSINELDA_DATA_MODE=demo`, `DEMO_UNIFIED_LOGIN=1`, `DEMO_STAFF_LOGIN=1`.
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

- La Preview está protegida por Vercel Authentication; las pruebas remotas requieren una sesión autorizada de Vercel o un bypass de protección.
- Blob no se verificó por falta de token/almacén accesible.
- Las cuentas demo y sus contraseñas no se documentan ni se versionan.
- Los datos de demostración no sustituyen una base comercial ni precios oficiales.
