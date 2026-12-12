# Autenticación por credenciales y cuentas individuales

## Problema

La entrada unificada del PR #35 aún pedía elegir Cliente, Cajero o Administrador. El personal usaba códigos compartidos por rol, no cuentas individuales. Las demos dependían casi por completo de banderas.

## Solución

- `/iniciar-sesion` usa un único formulario de correo/usuario y contraseña.
- `POST /api/auth/login` autentica contra cuentas de personal o clientes y devuelve el rol real.
- El rol nunca viaja desde el navegador: no se acepta `access`, `role`, `expectedRole` ni destino autoritativo.
- Los clientes conservan `customer_sessions`; el personal conserva `staff_sessions`. No se fusionaron sesiones.
- Migración `019_staff_accounts.sql`: cuentas individuales con usuario y correo únicos, scrypt, nombre, último acceso y auditoría. `staff_login_attempts.identifier_hash` agrega límite por cuenta.
- Migración `020_demo_environment.sql`: `environment_markers`; la marca `profile=demo-isolated` es obligatoria para demos.
- `/admin/empleados` permite crear, desactivar, reactivar y cambiar contraseñas. La desactivación y el cambio revocan sesiones.
- El script `provision:staff` crea la primera cuenta con `PROVISION_BOOTSTRAP=1` y las siguientes con un administrador actor.
- `STAFF_CODE_LOGIN=0` retira los códigos legados sin borrar historial.

## Política de destino

| Rol real | Destino inicial | Navegación |
| --- | --- | --- |
| Cliente | `/mi-cuenta` o `next` saneado | Club, pedidos y recompensas |
| Cajero | `/caja` | Sucursales asignadas |
| Administrador | `/admin` | Administración y caja autorizada |

Si una cuenta tiene más de un ámbito, el rol real manda. Un administrador puede abrir caja; un cajero nunca recibe administración.

## Demos

Condiciones simultáneas:

1. `DEMO_UNIFIED_LOGIN=1`.
2. Host `rosinelda-ops-demo-*` o `rosinelda-admin-demo-*`.
3. `environment_markers.profile=demo-isolated` en la base consultada.
4. Credenciales privadas `DEMO_CLIENT_*` y `DEMO_STAFF_*`.
5. `DEMO_STAFF_LOGIN=1` para cajero/administrador.

La marca se consulta en la base. Una base comercial sin la marca no habilita demos aunque alguien copie banderas. Los códigos y contraseñas se resuelven en el servidor y no se envían al navegador.

## Verificación

Entorno: build de producción, base Turso aislada `rosinelda-ops-demo`, migraciones 001–020, seed, cuentas demo provisionadas.

| Comando | Resultado |
| --- | --- |
| `lint`, `typecheck`, `test`, `build` | Pasan; 27 unitarias. |
| `db:verify-fresh`, `test:migrations` | Pasan; 20 migraciones, 0 violaciones FK, 7/7 escenarios. |
| `test:login` | Pasa: rol automático, cliente/cajero/admin, credenciales inválidas, manipulación de rol, empleado desactivado, cambio de contraseña con revocación, logout, demos y responsive. |
| `test:customer`, `test:pos`, `test:admin`, `test:security`, `test:branches`, `test:staff`, `test:v2-ui` | Pasan. |

## Riesgos y pendientes

- El script de aprovisionamiento usa las credenciales de la base; debe ejecutarse solo desde un entorno autorizado.
- La cuenta demo de cliente sigue siendo ficticia; su contraseña se configura por variable privada.
- Las demos de personal siguen siendo poderosas por diseño: solo deben apuntar a una base aislada y con la marca demo.
- No se implementó autoservicio de cambio de contraseña para empleados; administración puede rotarla.
- No se fusionó ni desplegó producción.
