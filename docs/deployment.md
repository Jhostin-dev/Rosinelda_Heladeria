# Preparación para Vercel

Para una Preview aislada paso a paso, consulta la [guía de Preview y auditoría final](preview.md).

## Principio

La aplicación se despliega en Vercel con Turso Cloud y Vercel Blob. El build no ejecuta migraciones ni escribe en producción. Las migraciones se aplican de forma explícita contra una base de staging o producción autorizada.

## Variables de entorno

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | Sí | URL `libsql://...turso.io` de la base del entorno. |
| `TURSO_AUTH_TOKEN` | Sí | Token de escritura leído solo en el servidor. |
| `POS_ADMIN_CODE` | No | Código legado de administración; dejar de usar tras migrar a cuentas. |
| `POS_CASHIER_CODE` | No | Código legado de caja; dejar de usar tras migrar a cuentas. |
| `STAFF_CODE_LOGIN` | No | `0` desactiva los códigos legados; las cuentas individuales siguen funcionando. |
| `ROSINELDA_DATA_MODE` | No | `demo` solo en el entorno con base aislada; muestra la insignia de demostración. |
| `DEMO_UNIFIED_LOGIN` | No | `1` habilita demos automáticas solo con base aislada, marca demo y host `*-demo-*`. Vacío en producción. |
| `DEMO_STAFF_LOGIN` | No | `1` habilita demos de cajero/administrador; exige las demás condiciones. Vacío en producción. |
| `DEMO_CLIENT_*`, `DEMO_ADMIN_*`, `DEMO_CASHIER_*` | No | Correo y contraseña privados de las cuentas demo; solo en Preview aislada. |
| `CART_TAX_BPS` | No | Respaldo de IVA si la base no tiene `tax_rates`. La fuente principal es `tax_rates` (15 % en el seed). |
| `BLOB_READ_WRITE_TOKEN` | No | Token de Vercel Blob para futuras cargas administrativas de imágenes. |

Reglas:

- Nunca usar el prefijo `NEXT_PUBLIC_` para Turso, tokens, códigos o secretos.
- Usar bases distintas para Preview/staging y Producción.
- Usar códigos de caja distintos por rol y por entorno.
- No reutilizar la base de demostración para producción.

Comprobación local sin imprimir valores:

```powershell
npm.cmd run env:check
```

## Vercel

1. Importar el repositorio de GitHub en Vercel.
2. Configurar las variables privadas en **Project Settings → Environment Variables** para Preview y Production.
3. Asociar la base Turso del entorno.
4. Configurar Vercel Blob si se habilitará la administración de imágenes.
5. Desplegar una vista previa.
6. Ejecutar las migraciones manualmente contra la base de staging.
7. Ejecutar las pruebas de humo sobre la URL de Preview.
8. No promover a producción sin autorización.

El build de Vercel es `npm run build`. No se ejecuta `db:migrate` automáticamente en el build.

## Turso y migraciones

- Las credenciales solo se leen en el servidor y en scripts administrativos.
- El cliente de Turso no se expone al navegador.
- Las migraciones se aplican con `npm run db:migrate` desde un entorno autorizado.
- Migraciones `019`/`020` añaden cuentas individuales y la marca de entorno demo. Tras aprovisionar el administrador, las cuentas se gestionan en `/admin/empleados`.
- `STAFF_CODE_LOGIN=0` retira los códigos heredados cuando las cuentas están verificadas.
- La marca `environment_markers.profile=demo-isolated` solo se crea en la base aislada de demostración; nunca en producción.
- El seed `npm run db:seed -- --demo` solo se ejecuta en una base de demostración.
- No renombrar migraciones ya aplicadas. Las nuevas usan el siguiente número disponible.
- No ejecutar operaciones destructivas ni borrar datos de producción.

## Vercel Blob e imágenes

- `product_images.src` acepta rutas locales `/images/...` o URLs HTTPS de `*.public.blob.vercel-storage.com`.
- `next.config.ts` permite únicamente ese host remoto.
- `BLOB_READ_WRITE_TOKEN` queda preparado para una futura pantalla de carga; no se publica ni se usa en el cliente.
- Las imágenes administradas pendientes deben subirse a Vercel Blob y guardar URL, alt, ancho y alto en `product_images`.
- No se usan servicios externos de imágenes no permitidos.

## Seguridad

- Cookies de cliente y personal con `HttpOnly`, `SameSite` y `Secure` en HTTPS/Vercel.
- CSRF mitigado con validación de origen en rutas POST.
- Roles de administrador, cajero y cliente validados en el servidor.
- El cliente no envía identificadores para autorizar sus datos.
- Login de clientes: 5 fallos por correo o 20 por IP en 15 minutos.
- Registro de clientes: límite por IP en `customer_registration_attempts`.
- La caja y los canjes validan la sucursal autorizada.
- Finanzas y gastos verifican el rol administrador en el servidor; los turnos y reportes validan la sucursal de la organización.
- Encabezados de seguridad en `next.config.ts`: `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` y HSTS.
- `poweredByHeader: false`.
- No se exponen tokens en mensajes de error ni logs.
- Las cuentas públicas de demostración no tienen privilegios administrativos. Los códigos de caja son privados y de demostración.

## PWA

- El botón de instalación solo aparece si el navegador emite `beforeinstallprompt`.
- No hay enlaces APK ni instaladores ficticios.
- La app se muestra como instalada solo después de `appinstalled`.
- Para una PWA completa faltan iconos PNG 192/512 y un manifest con service worker; no se simulan.

## Rendimiento

- Imágenes con `next/image`, tamaños responsivos y formatos WebP.
- Componentes de servidor para catálogo, cuentas y seguimiento.
- Consultas a Turso con índices y límites.
- Evitar `use client` en páginas que solo leen datos.
- Revisar layout shifts en la navegación móvil después de cada cambio visual.

## Pruebas de humo en Preview

1. `/` carga la landing y el catálogo.
2. `/catalogo` y una ficha de producto cargan datos de Turso.
3. `/constructor` calcula una combinación y agregar al carrito.
4. `/carrito` muestra subtotal, IVA y total.
5. `/checkout` permite pedido de invitado y de cliente registrado.
6. `/pedido/[code]` muestra seguimiento.
7. `/registro` e `/iniciar-sesion` funcionan.
8. `/mi-cuenta`, `/mis-pedidos` y `/mis-recompensas` cargan datos propios.
9. `/caja` permite elegir una sucursal autorizada y `/caja/pedidos` gestiona pedidos.
10. `/sucursales` valida permisos.
11. Un canje `REC-XXXXXXXX` se confirma y descuenta inventario.
12. `/caja/turno` abre y cierra un turno con efectivo esperado y diferencia.
13. `/admin/finanzas` muestra comparación por sucursal y exporta CSV/PDF.
14. `/robots.txt` no indexa rutas privadas.

## Comandos de verificación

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

Las pruebas de integración requieren una base de staging aislada y códigos privados:

```powershell
npm.cmd run test:branches -- --demo <URL>
npm.cmd run test:customer -- --demo <URL>
npm.cmd run test:pos -- --demo <URL>
npm.cmd run test:builder-ui -- <URL>
npm.cmd run test:integration -- --demo <URL>
npm.cmd run test:redemption -- --demo <URL>
npm.cmd run test:checkout -- --demo <URL>
npm.cmd run test:finance -- --demo <URL>
npm.cmd run test:login -- --demo <URL>
```

## Limitaciones conocidas

- No se realizó despliegue de producción en esta etapa.
- La administración visual de imágenes y recompensas queda pendiente.
- La entrega a domicilio es declarativa en la demostración.
- No se emiten facturas tributarias del SRI.
- No se integran pagos reales.
- Los reportes financieros son administrativos y de demostración; no sustituyen una declaración tributaria.
