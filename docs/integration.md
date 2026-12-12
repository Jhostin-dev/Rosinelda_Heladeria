# Integración unificada de Rosinelda Smart

Rama `integration/rosinelda-unified`: reúne todos los avances aprobados sobre `main` (c1fbcc8).

## Módulos integrados

| PR | Módulo | Estado |
| --- | --- | --- |
| #23 (+#19+#20) | Caja reorganizada, catálogo oficial corregido, administración de productos e inventario | integrado |
| #16 | Identificación por cédula y cuentas demo | integrado |
| #21 | Auditoría integral y privacidad | integrado |
| #22 | Constructor con capas fotográficas | integrado |
| #24 | Correcciones finales del constructor | integrado |
| #25 | Análisis competitivo (docs) | integrado |
| #26 | Dashboard administrativo y conciliación financiera | integrado |

**No integrados (obsoletos):** #17 (catálogo anterior, sustituido por #20) y #18 (constructor SVG anterior, sustituido por #22+#24).

## Migraciones (secuencia final, sin colisión)

`db:verify-fresh` valida 15 migraciones, 61 tablas, 5 vistas y 0 violaciones de claves foráneas.

| Archivo | Contenido |
| --- | --- |
| `001_initial.sql` … `012_shifts_expenses.sql` | esquema base |
| `013_catalog_publish.sql` | columna `products.purchasable` (ya aplicada en la base dev; **no se renombró**) |
| `014_customer_identity.sql` | identidad sintética (renombrada desde `013_customer_identity.sql`) |
| `015_admin_catalog_inventory.sql` | historial de productos y entradas de inventario (renombrada desde `014_admin_catalog_inventory.sql`) |

### Estrategia para bases existentes (idempotencia)

Se detectó que `rosinelda-identity-preview` tiene registrada `013_customer_identity.sql` (nombre anterior), mientras `rosinelda-smart-db` usa los nombres nuevos. Para que **cualquier** base (limpia, actualizada o con historial anterior) migre sin errores:

- `scripts/database.mjs` aplica cada sentencia tolerando `duplicate column name` y `already exists` (objetos ya creados se omiten).
- Las migraciones usan `IF NOT EXISTS` en tablas, índices y vistas.
- `db:verify-fresh` valida 15 migraciones, 61 tablas, 5 vistas, 0 violaciones de claves foráneas, en base limpia y con reaplicación simulada (sin duplicados).

## Conflictos resueltos

- `package.json`: scripts `test:staff`/`test:admin` + `demo:accounts`.
- `scripts/verify-migrations.mjs`: se conservó la versión dinámica (`files.length`, `>= 58`) y se añadió la migración de identidad.
- `scripts/test-{security,customer,checkout,redemption}.mjs`: `syntheticIdentity()` generaba cédulas inválidas (~40 % de las veces, tercer dígito 6–9); se corrigió a `identityRandomInt(6_000_000)`.

## Pruebas ejecutadas (base de demostración)

`lint`, `typecheck`, `test` (22), `build`, `db:verify-fresh`, `db:verify`, `test:catalog`, `test:integration`, `test:security`, `test:branches`, `test:customer`, `test:checkout`, `test:redemption`, `test:pos`, `test:finance`, `test:staff`, `test:builder-ui`, `test:builder-photo`, `test:admin` — **todas pasan**.

`test:admin` se ejecutó contra la base dedicada `rosinelda-admin-demo` (creación de producto, receta, foto, entrada de mercadería, mínimos, cambio de precio, venta, factura, desactivación, permisos y diseño responsive).

## Variables de entorno nuevas (identidad)

La identificación por cédula requiere `CUSTOMER_IDENTITY_SECRET` (≥ 32 caracteres) y, para datos ficticios, `DEMO_IDENTITIES=1`. Pendiente documentarlas en `.env.example`.

## Nota de despliegue

Vercel está conectado con **autodespliegue** (Preview en PR y producción en `main`). Por eso esta rama **no se fusiona automáticamente a `main`**: se deja lista para que, tras configurar la protección del despliegue (o autorizar el despliegue de producción), se integre manualmente.
