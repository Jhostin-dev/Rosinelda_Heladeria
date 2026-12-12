# Acceso unificado y roles

## Arquitectura existente

Rosinelda Smart mantiene **dos sistemas de sesión separados**, sin tablas ni cookies fusionadas:

| Espacio | Credencial | Cookie | Sesión | Autorización |
| --- | --- | --- | --- | --- |
| Cliente | Correo y contraseña | `rosinelda_customer` (HttpOnly, SameSite=Lax) | `customer_sessions`, 30 días, revocable al cerrar sesión | Servidor valida la sesión y la titularidad de cada consulta |
| Cajero / administrador | Código privado por rol (`POS_CASHIER_CODE`, `POS_ADMIN_CODE`) | `rosinelda_pos` (HttpOnly, SameSite=Strict) | `staff_sessions`, 4 horas, revocable | Servidor valida rol, organización y sucursal |

`/iniciar-sesion` unifica la presentación, no los mecanismos. No se creó un tercer login ni se comparten cookies entre cliente y personal.

## Ruta y parámetros

`GET /iniciar-sesion?access=client|cashier|admin&next=<ruta-interna>`

- `access` preselecciona el espacio visual. Un valor inválido vuelve a `client`.
- `next` solo se usa para clientes y se sanea con `safeNextPath`. Si apunta a `/admin` o `/caja`, se reemplaza por `/mi-cuenta`.
- Sin `access`, si existe sesión de personal se redirige a `/admin` o `/caja`; si existe sesión de cliente, a `next` o `/mi-cuenta`.
- El selector de rol actualiza `access` con `history.replaceState`; no recarga ni concede permisos.

## Endpoints

### Cliente

`POST /api/cuenta` conserva `login`, `register`, `logout` e `identity`. Se añade:

```json
{ "action": "demo-login" }
```

Solo responde si `demoCapabilities().client` es verdadero. Inicia sesión con la cuenta ficticia del seed y devuelve la misma forma que `login`. La contraseña demo se resuelve en el servidor y no se incluye en el HTML.

### Personal

`POST /api/caja` conserva `login`, `logout`, `member-lookup`, `checkout` y `void`. Se añade:

```json
{ "action": "login", "code": "...", "expectedRole": "cashier" }
{ "action": "demo-login", "role": "cashier" }
```

- `expectedRole` es una **restricción adicional** del cliente, nunca una concesión. Si vale `admin` y el código pertenece a caja, responde `403` sin crear sesión.
- `login` devuelve `{ ok: true, role }` con el rol real de la sesión.
- `demo-login` solo responde si `demoCapabilities().staff` es verdadero; resuelve el código en el servidor y nunca lo expone.
- El cajero no puede abrir administración: `/admin` vuelve a `/caja` y `/api/admin/dashboard` responde `403`.
- Un administrador autenticado puede usar caja con su rol real.

## Redirecciones

| Resultado real | Destino |
| --- | --- |
| Cliente | `next` saneado o `/mi-cuenta` |
| Cajero | `/caja` |
| Administrador | `/admin` |

La redirección se decide con el rol devuelto por el servidor. Las rutas vuelven a validar la cookie y los permisos; ninguna URL ni selector sustituye esa validación.

## Demostraciones

`lib/auth/demo-policy.ts` implementa la política pura y `lib/auth/demo.ts` la aplica en el servidor:

```text
client = host ∈ { rosinelda-ops-demo-*, rosinelda-admin-demo-* } ∧ DEMO_UNIFIED_LOGIN=1
staff  = client ∧ DEMO_STAFF_LOGIN=1
```

- Sin las banderas, los botones aparecen deshabilitados como **No disponible**.
- Con una URL de base comercial, las banderas no habilitan nada.
- El host se comprueba en el servidor; no se acepta un parámetro del navegador.
- No existe ningún parámetro de consulta que cambie roles o conceda privilegios.

## Seguridad

- Los códigos de personal y las contraseñas privilegiadas nunca se incluyen en HTML, JavaScript del cliente, `NEXT_PUBLIC_*`, README ni capturas. La cuenta demo de cliente es ficticia y no tiene privilegios administrativos.
- Los formularios no precargan credenciales.
- El acceso mantiene los límites de intentos de cliente y de personal, la revocación de sesiones y el cierre con `logout`.
- `SameSite=Strict` para personal; `SameSite=Lax` para clientes.
- El servidor aplica `checkAdmin`, `canUseBranch`, `requireAdmin`, `requireStaff` y `requireCustomer` en las rutas existentes.
- La demo de personal queda deshabilitada por defecto y solo puede activarse explícitamente sobre una base aislada.

## Pruebas

`npm run test:login -- --demo http://127.0.0.1:3000` verifica:

- render de los tres selectores, campos vacíos y ausencia de credenciales privadas en el HTML;
- navegación del selector con teclado;
- cliente correcto e inválido, cierre y sesión expirada;
- cajero correcto, rechazo de `/admin` y rechazo del código de cajero en la opción Administrador;
- administrador correcto;
- demos de cliente, cajero y administrador cuando el entorno las autoriza;
- responsive a 390, 768 y 1440 px.

`npm test` incluye la política de demos y los destinos de rol.
