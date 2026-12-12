# Autenticación, cuentas de personal y demos

## Una sola entrada

`/iniciar-sesion` muestra un único formulario con **correo electrónico o usuario** y **contraseña**. El usuario no elige un rol. `POST /api/auth/login` autentica en el servidor y devuelve el rol real:

| Rol real | Destino |
| --- | --- |
| Cliente | `next` interno saneado o `/mi-cuenta` |
| Cajero | `/caja` |
| Administrador | `/admin` |

El navegador no envía rol, `expectedRole` ni destino autoritativo. Cualquier parámetro adicional se ignora. Las rutas vuelven a validar cookies, rol, organización y sucursal. La cuenta con acceso a varios espacios se resuelve por su rol real: un administrador entra a `/admin` y puede abrir caja desde la navegación autorizada.

## Arquitectura de sesiones

Se conservan dos sesiones independientes:

| Espacio | Cookie | Tabla | Duración |
| --- | --- | --- | --- |
| Cliente | `rosinelda_customer` (HttpOnly, Lax) | `customer_sessions` | 30 días |
| Personal | `rosinelda_pos` (HttpOnly, Strict) | `staff_sessions` | 4 horas |

`/api/auth/login` es una fachada de orquestación: reutiliza `lib/customers/auth.ts` y `lib/pos/accounts.ts`. No fusiona tablas, cookies ni permisos.

## Cuentas individuales de personal

Migración `019_staff_accounts.sql`:

- `staff_accounts`: `staff_id` 1:1 con `staff_users`, correo y usuario únicos `NOCASE`, hash scrypt, nombre, alta, último acceso y fecha de cambio de contraseña.
- `staff_login_attempts.identifier_hash`: límite por cuenta además del límite por IP.
- `staff_account_audit`: creación, cambio de contraseña, desactivación y reactivación.

El rol sigue en `staff_users.role`; las sucursales en `staff_branch_assignments`; la organización en `staff_organizations`. La contraseña se verifica con scrypt (`N=16384, r=8, p=1`) y nunca se guarda ni se registra en claro.

### Ciclo de vida

- **Crear:** administrador autorizado desde `/admin/empleados` o script de aprovisionamiento. Exige nombre, correo, usuario, contraseña de 12–128 caracteres con letras y números, rol y, para cajero, al menos una sucursal de su organización.
- **Desactivar:** `staff_users.active=0` y revocación inmediata de `staff_sessions`. El login responde con el error genérico.
- **Reactivar:** vuelve a permitir el acceso; no restaura sesiones revocadas.
- **Cambiar contraseña:** actualiza el hash, registra la fecha y revoca todas las sesiones anteriores.
- **Último administrador:** no puede desactivarse; tampoco la propia cuenta.
- **Correo cruzado:** no se permite reutilizar un correo de cliente.

## Aprovisionamiento inicial

Script privado, ejecutado solo por el propietario con credenciales de la base:

```powershell
$env:PROVISION_CONFIRM="rosinelda-staff"
$env:PROVISION_BOOTSTRAP="1"
$env:STAFF_EMAIL="admin@example.invalid"
$env:STAFF_USERNAME="admin.local"
$env:STAFF_NAME="Administración"
$env:STAFF_PASSWORD="<contraseña privada de 12+ caracteres>"
$env:STAFF_ROLE="admin"
$env:STAFF_ORGANIZATION_ID="<organización>"
npm.cmd run provision:staff
```

- La primera cuenta exige `PROVISION_BOOTSTRAP=1` y solo funciona si no existe un administrador activo en la organización.
- Las cuentas posteriores exigen `PROVISION_ACTOR_EMAIL` de un administrador activo.
- El script no imprime la contraseña.
- Para cajero, `STAFF_BRANCH_IDS` es obligatorio y se valida contra la organización.
- `PROVISION_DEMO_ISOLATION=1` inserta `environment_markers.profile=demo-isolated`; úsalo solo en la base aislada.

## Retiro de códigos heredados

`POS_ADMIN_CODE`/`POS_CASHIER_CODE` siguen funcionando durante la transición. Una vez verificadas las cuentas individuales:

```text
STAFF_CODE_LOGIN=0
```

La ruta `/api/caja` rechaza entonces el login por código. No se eliminan ventas, sesiones ni auditoría histórica.

## Demostraciones aisladas

La sección «Explora Rosinelda Smart» conserva tres tarjetas: cliente, cajero y administrador. Cada botón inicia la demo en el servidor, sin mostrar credenciales.

Se habilitan solo si se cumplen **todas** estas condiciones:

1. `DEMO_UNIFIED_LOGIN=1`.
2. Host Turso `rosinelda-ops-demo-*` o `rosinelda-admin-demo-*`.
3. `environment_markers.profile = demo-isolated` en esa base.
4. Credenciales privadas `DEMO_CLIENT_*` y, para personal, `DEMO_ADMIN_*`/`DEMO_CASHIER_*`.
5. Para cajero/administrador, además `DEMO_STAFF_LOGIN=1`.

La comprobación de la marca se hace en la base, no solo con una bandera. Una base comercial sin la marca nunca habilita demos. Los botones aparecen como **No disponible** si falta una condición.

### Preparar una Preview aislada

1. Crear una base Turso exclusiva para la Preview.
2. Aplicar migraciones y seed; importar catálogo de ejemplo si corresponde.
3. Ejecutar `provision:staff` para administrador y cajero ficticios con `PROVISION_DEMO_ISOLATION=1` y contraseñas privadas.
4. Configurar en Vercel Preview las variables `DEMO_*`, `ROSINELDA_DATA_MODE=demo`, `DEMO_UNIFIED_LOGIN=1` y `DEMO_STAFF_LOGIN=1`.
5. No copiar esas variables a Production ni apuntar la Preview a la base comercial.
6. Verificar que la base de Production no contiene `environment_markers.profile=demo-isolated`.

## Seguridad

- Rate limit por IP y por identificador de cuenta; error genérico para evitar enumeración.
- Cookies HttpOnly, `SameSite=Strict` para personal, `Secure` en HTTPS/Vercel.
- CSRF: validación de origen y `Sec-Fetch-Site` en `/api/auth/login` y APIs de escritura.
- Revocación de sesiones en logout, desactivación y cambio de contraseña.
- No se aceptan roles, destinos ni privilegios desde el navegador.
- No hay contraseñas ni códigos privados en HTML, JavaScript, README, capturas o variables públicas.

## Pruebas

`npm run test:login -- --demo http://127.0.0.1:3000` verifica login automático de los tres roles, credenciales inválidas, intento de manipular el rol, cajero bloqueado en administración, cliente bloqueado en caja, empleado desactivado, cambio de contraseña con revocación, demos y responsive. `npm test` cubre la política de demos y el marcador. `npm run test:migrations` verifica las migraciones 001–020 y su idempotencia.
