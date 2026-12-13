# Estado actual de Rosinelda Smart

Fecha de revisión: 12 de diciembre de 2026 (America/Guayaquil).  
Alcance: `origin/main`, producción, base Turso comercial y entorno aislado. No se ejecutaron escrituras sobre producción.

## GitHub

| Elemento | Estado |
| --- | --- |
| `main` | `fb5289d` — merge del PR #38 (release readiness) |
| Último PR fusionado | #38, preflight y documentación de lanzamiento |
| CI de `main` | Éxito (run `49046910387`) |
| PR abiertos | Ninguno al momento de esta foto |
| PR históricos #23, #24, #26 | Cerrados; sus HEAD forman parte de la ascendencia de `main`; sus PR no se fusionaron por separado, pero sus cambios ya están incorporados |
| Alcance de la foto | Estado observado el 13/12/2026; no es una cola de PR permanente |
| Migraciones en Git | 001-021 |
| Scripts | `package.json` confirmado; incluye pruebas, migraciones, demo y aprovisionamiento |
| Documentación | README, contratos, auditorías y diseño V2 presentes |

## Producción HTTP

`https://rosinelda-heladeria-iota.vercel.app` respondió sin errores de red.

| Ruta | Respuesta observada |
| --- | --- |
| `/`, `/catalogo`, `/constructor`, `/carrito`, `/checkout`, `/registro` | 200 |
| `/iniciar-sesion` | 200; formulario único, «Explora Rosinelda Smart» y demos visibles como «No disponible» |
| `/mi-cuenta` sin sesión | 307 a `/iniciar-sesion` |
| `/admin`, `/admin/finanzas`, `/admin/empleados` sin sesión | 200 con `NEXT_REDIRECT;replace;/caja;307`; no se observó contenido administrativo |
| `/caja` | 200; pantalla de acceso |
| `/api/cuenta` | 200 con `customer:null` |
| `/api/caja`, `/api/admin/dashboard`, `/api/finanzas` | 401 |
| `/robots.txt` | 200 |

El HTML de producción contiene el formulario de credenciales, «Explora Rosinelda Smart», los tres botones demo y el estado «No disponible», coherente con el código posterior al PR #37. No se observaron contraseñas ni códigos en el HTML.

Limitación: no hay Vercel CLI ni token disponible, y la API de GitHub Deployments no devolvió despliegues. El commit exacto desplegado y las variables de Vercel no pudieron verificarse desde este entorno.

## Turso comercial

Base inspeccionada en modo lectura: `rosinelda-smart-db` (2.0 MB).

| Comprobación | Resultado |
| --- | --- |
| Migraciones aplicadas | 15: `001`–`015` |
| Migraciones ausentes | `016`, `017`, `018`, `019`, `020`, `021` |
| `PRAGMA integrity_check` | `ok` |
| Violaciones de claves foráneas | 0 |
| Productos | 22; 22 activos; 1 comprable; 21 activos sin precio |
| Pedidos de caja | 148; 1 pagado; 109 anulados |
| Pedidos públicos | 0 |
| Movimientos de inventario | 671 |
| Personal existente | 2 cuentas legadas de `staff_users`; 0 cuentas individuales |
| `staff_sessions` | No existe |
| `staff_accounts` | No existe |
| `environment_markers` | No existe |
| `inventory_writeoffs` / `inventory_transfers` | No existen |
| `admin_category_changes` | No existe |

La base comercial **no es compatible todavía con el código de `main`** que usa sesiones de personal, cuentas individuales, dashboard V2, inventario V2 y administración de categorías. El login unificado de personal y el login por código fallan en producción hasta aplicar las migraciones.

No se pudo confirmar desde Vercel qué base usa exactamente Production. La inspección se realizó sobre la base comercial identificada por nombre y por el estado histórico de migraciones. Esta asociación debe confirmarse en Vercel antes de operar.

## Entorno aislado

Base `rosinelda-ops-demo`, usada para pruebas de escritura:

- 21 migraciones aplicadas.
- `staff_sessions`, `staff_accounts`, `staff_account_audit`, `environment_markers`, mermas y transferencias presentes.
- Marca `environment_markers.profile=demo-isolated`.
- Tres cuentas demo de personal aprovisionadas (administrador, cajero y cocina).
- `DEMO_UNIFIED_LOGIN=1`, `DEMO_STAFF_LOGIN=1` y credenciales demo privadas configuradas localmente.
- No es una Preview de Vercel ni está conectada a producción.

## Vercel Blob

- El código valida JPEG/PNG/WebP, 3 MiB, contenido estático y convierte a WebP; la URL se persiste en `product_images`.
- La galería local funciona sin Blob.
- No hay `BLOB_READ_WRITE_TOKEN` disponible localmente ni acceso a Vercel para comprobar el almacén desplegado.
- No se realizó una carga real en Blob. Estado: **no verificado**.

## Hallazgos críticos

| Problema | Gravedad | Causa | Solución | Estado |
| --- | --- | --- | --- | --- |
| Producción sin migraciones 016-021 | Crítica | Las migraciones se aplican manualmente y no se ejecutaron | Respaldo, ensayo aislado, autorización, migrar y verificar | Pendiente del propietario |
| Login de personal roto en producción | Crítica | Faltan `staff_sessions` y `staff_accounts` | Aplicar 017/019 y aprovisionar cuentas | Pendiente |
| Cuentas de personal inexistentes en producción | Crítica | No hay `staff_accounts` | Ejecutar `provision:staff` con credenciales privadas | Pendiente del propietario |
| Demo no desplegada como Preview | Alta | Solo existe base aislada local | Crear Preview con base y variables propias | Pendiente de configuración |
| Blob no verificado | Media | Sin token/almacén accesible | Configurar Blob y probar en Preview | Pendiente del propietario |
| `/admin` responde 200 con redirección de streaming | Baja | Next.js envía shell antes del redirect | No filtra datos; revisar en una fase posterior | Aceptado como riesgo menor |
| Precios oficiales ausentes | Alta para venta real | No hay precios confirmados | Mantener no comprable y cargar precios autorizados | Pendiente del propietario |
| Vibe Pack/microinteracción no confirmados | Alta para admisión | Requisito organizativo | Confirmar bases y grabar evidencia | Pendiente del propietario |
