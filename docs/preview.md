# Preview de Vercel y auditoría final

Esta guía prepara una Preview de Rosinelda Smart con una base Turso aislada. **No autoriza desplegar producción ni publicar una Preview abierta a Internet.** La Preview debe usar Vercel Authentication o una protección equivalente.

## Estado de esta auditoría

- `main` auditado: `4e41849` (merge del PR #14).
- CI del último commit de `main`: **Calidad y build — exitoso**.
- Worktree de trabajo: `chore/preview-readiness`, creado desde `origin/main`.
- Migraciones revisadas: `001_initial.sql` a `012_shifts_expenses.sql`.
- Reproducibilidad local de las 12 migraciones: verificada con `npm run db:verify-fresh`.
- Base Turso Preview: **pendiente de crear**. El entorno no tiene `turso` CLI ni un token de plataforma de Turso; el token de base existente no sirve para crear bases nuevas.
- Preview pública: **no publicada**. Requiere autorización y configurar Vercel/Turso.

## Aislamiento obligatorio

La Preview no debe apuntar a la base de demostración compartida ni a Producción. Usa una base Turso nueva, por ejemplo `rosinelda-preview`, y códigos de caja distintos de los de Producción.

| Variable | Preview | Producción |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | Base `rosinelda-preview` | Base de Producción |
| `TURSO_AUTH_TOKEN` | Token de escritura de Preview | Token de Producción |
| `POS_ADMIN_CODE` | Legado opcional | Vacío tras migrar |
| `POS_CASHIER_CODE` | Legado opcional | Vacío tras migrar |
| `STAFF_CODE_LOGIN` | `0` tras verificar cuentas | `0` |
| `ROSINELDA_DATA_MODE` | `demo` si la base es aislada | Vacío |
| `DEMO_UNIFIED_LOGIN` | `1` solo con base aislada y marca demo | Vacío |
| `DEMO_STAFF_LOGIN` | `1` solo con base aislada y autorización | Vacío |
| `DEMO_CLIENT_*`, `DEMO_ADMIN_*`, `DEMO_CASHIER_*` | Credenciales privadas de demo | Vacío |
| `CART_TAX_BPS` | Opcional, `0` solo como respaldo | Según operación |
| `BLOB_READ_WRITE_TOKEN` | Opcional si se habilitará Blob | Solo Producción si corresponde |

Nunca uses `NEXT_PUBLIC_` para Turso, tokens, códigos de caja o secretos. `npm run env:check` rechaza esas variables y `npm run check:client-secrets` revisa los archivos del navegador.

### Cuentas individuales y demo aislada

Después de aplicar migraciones y seed en la base Preview, crea las cuentas ficticias con el script privado:

```powershell
$env:PROVISION_CONFIRM="rosinelda-staff"
$env:PROVISION_BOOTSTRAP="1"
$env:PROVISION_DEMO_ISOLATION="1"
$env:STAFF_EMAIL="admin@example.invalid"
$env:STAFF_USERNAME="admin.preview"
$env:STAFF_NAME="Administración Preview"
$env:STAFF_PASSWORD="<privada>"
$env:STAFF_ROLE="admin"
$env:STAFF_ORGANIZATION_ID="<organización>"
npm.cmd run provision:staff
```

Repite para el cajero con `PROVISION_ACTOR_EMAIL`, `STAFF_ROLE=cashier` y `STAFF_BRANCH_IDS`. Configura `DEMO_ADMIN_EMAIL/PASSWORD` y `DEMO_CASHIER_EMAIL/PASSWORD` con esas credenciales. `PROVISION_DEMO_ISOLATION=1` crea `environment_markers.profile=demo-isolated`, requisito adicional de los botones demo. No copies esas variables a Production.

Después de validar las cuentas, define `STAFF_CODE_LOGIN=0` en Preview y Production para retirar los códigos heredados. Las ventas y sesiones históricas se conservan.

## Crear la base Turso Preview

Desde el panel de Turso o con la CLI autenticada:

```powershell
turso db create rosinelda-preview
turso db show rosinelda-preview --url
turso db tokens create rosinelda-preview --expiration 30d
```

Guarda la URL y el token únicamente en un gestor de secretos y en las variables Preview de Vercel. No los pegues en el repositorio, en capturas ni en logs.

### Aplicar migraciones 001–012

El script `preview:db` exige variables `PREVIEW_*` y una confirmación explícita. No lee `.env.local` y se niega a usar la misma URL que `TURSO_DATABASE_URL`.

```powershell
$env:PREVIEW_TURSO_DATABASE_URL="libsql://rosinelda-preview-<sufijo>.turso.io"
$env:PREVIEW_TURSO_AUTH_TOKEN="<token-de-preview>"
$env:PREVIEW_DB_CONFIRM="rosinelda-preview"
npm.cmd run preview:db -- --seed --demo
Remove-Item Env:PREVIEW_TURSO_AUTH_TOKEN
```

El resultado esperado es:

- 12 migraciones registradas;
- 57 tablas y 4 vistas;
- datos ficticios del seed;
- 0 violaciones de `PRAGMA foreign_key_check`.

Para comprobar la reproducibilidad sin Turso remoto:

```powershell
npm.cmd run db:verify-fresh
```

Este comando crea una base libSQL temporal, aplica las 12 migraciones, ejecuta el seed dos veces, comprueba claves foráneas y elimina la base temporal.

## Configurar Vercel

1. Importa `Jhostin-dev/Rosinelda_Heladeria` en Vercel o abre el proyecto existente.
2. Framework: **Next.js**. Node.js: **22.x**. Instalación: `npm ci`. Build: `npm run build`.
3. En **Settings → Environment Variables**, agrega las variables de la tabla anterior **solo para Preview**. No copies secretos de Production.
4. En **Deployment Protection**, activa **Vercel Authentication** para que la Preview no sea pública.
5. Conecta la rama `chore/preview-readiness` o abre el PR para que Vercel genere un Preview Deployment.
6. No ejecutes `vercel --prod` ni promuevas el deployment.
7. Ejecuta las migraciones con `preview:db` **antes** de probar la Preview.

### Blob

`BLOB_READ_WRITE_TOKEN` es opcional. La aplicación actual usa imágenes locales en `public/images/`; la carga administrativa de imágenes sigue pendiente. Si se configura Blob:

- guarda el token solo en el servidor;
- no uses `NEXT_PUBLIC_BLOB_READ_WRITE_TOKEN`;
- mantén el host permitido `*.public.blob.vercel-storage.com` en `next.config.ts`.

## Comprobaciones locales ejecutadas

```powershell
npm.cmd ci
npm.cmd run env:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run check:client-secrets
npm.cmd run db:verify-fresh
npm.cmd run db:verify
```

`check:client-secrets` revisa `.next/static` y `public` contra las variables privadas cargadas y no imprime sus valores. En esta auditoría: 49 archivos revisados, 0 valores expuestos.

## Recorrido completo

Las pruebas de integración cubren el recorrido y se ejecutan contra una base de demostración aislada, nunca contra Producción:

| Recorrido | Prueba |
| --- | --- |
| Landing, catálogo, constructor, carrito, IVA | `test:builder-ui`, `test:integration` |
| Registro, sesión, cliente, historial, sellos | `test:customer` |
| Checkout público, invitado, seguimiento | `test:checkout` |
| Caja, pagos simulados, factura, anulación, inventario | `test:pos` |
| Inventario y permisos por sucursal | `test:branches` |
| Canje de recompensas | `test:redemption` |
| Turnos, gastos, finanzas, CSV/PDF | `test:finance` |
| Encabezados, origen, registro y robots | `test:security` |

Con el servidor activo contra la base de demostración:

```powershell
npm.cmd run test:integration -- --demo http://localhost:3000
npm.cmd run test:builder-ui -- http://localhost:3000
npm.cmd run test:branches -- --demo
npm.cmd run test:pos -- --demo
npm.cmd run test:customer -- --demo
npm.cmd run test:checkout -- --demo
npm.cmd run test:redemption -- --demo
npm.cmd run test:finance -- --demo
npm.cmd run test:security -- --demo
npm.cmd run test:login -- --demo
```

## Seguridad revisada

- Sesión de personal: cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS/Vercel, HMAC y expiración.
- Sesión de cliente: cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS/Vercel, token aleatorio y hash en Turso.
- Endpoints administrativos: rol `admin` verificado en servidor; cajero recibe `403`.
- Sucursales: `canUseBranch` valida la organización y la asignación; el ID del navegador no concede acceso.
- CSRF: validación de `Origin`, `Sec-Fetch-Site` y `Content-Type` en POST sensibles.
- Rate limiting: login de clientes y registros por correo/IP.
- Cabeceras: `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, HSTS y `poweredByHeader: false`.
- Errores: las rutas devuelven mensajes controlados; no se imprimen tokens en logs de aplicación.
- Datos públicos: `/robots.txt` bloquea rutas privadas; la Preview debe tener protección de acceso.

## Limitaciones conocidas

- No se creó la base Preview por falta de credenciales de plataforma Turso.
- No se publicó una Preview por falta de autorización y configuración de Vercel.
- Las ventas de caja anteriores a `011` no tienen sucursal histórica verificable; se asignan a Local 1.
- Los movimientos de inventario anteriores a `007` sin `branch_id` no aparecen en el saldo por sucursal.
- No hay turnos históricos; el efectivo esperado aplica solo a turnos nuevos.
- Un pedido público en efectivo se reporta en ventas netas, pero no se suma al efectivo esperado de un turno de caja.
- La carga administrativa de imágenes en Vercel Blob sigue pendiente.
- Los reportes financieros son administrativos y de demostración, no declaraciones al SRI.

## Capturas

- [Landing de escritorio](capturas/escritorio.webp)
- [Landing móvil](capturas/movil.webp)
- [Constructor de escritorio](capturas/constructor-escritorio.webp)
- [Constructor móvil](capturas/constructor-movil.webp)
- [Checkout confirmado](capturas/checkout-confirmacion.webp)
- [Seguimiento móvil](capturas/checkout-seguimiento-movil.webp)
- [Caja de escritorio](capturas/fase3-caja.webp)
- [Caja móvil](capturas/fase3-caja-movil.webp)
- [Factura interna](capturas/fase3-factura.webp)
- [Recompensas del cliente](capturas/recompensas-cliente.webp)
- [Confirmación de canje en caja](capturas/recompensas-caja.webp)
- [Dashboard financiero](capturas/finanzas-escritorio.png)
- [Dashboard financiero móvil](capturas/finanzas-movil.png)
- [Turno de caja móvil](capturas/turno-caja-movil.png)
