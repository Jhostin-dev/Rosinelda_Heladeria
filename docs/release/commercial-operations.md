# Operación comercial: roles, caja, cocina y pedidos

Fecha: 13 de diciembre de 2026.
Rama: `feat/commercial-operations`.
Base: `main` `778ccfc` (incluye #42 y el mapa del footer de #41).

## Alcance implementado

### Roles y acceso

- Rol efectivo `kitchen` sobre el rol base de personal, sin reconstruir `staff_users`.
  - Migración `021_kitchen_role.sql`: añade `staff_users.job_role` con `CHECK` para `kitchen`.
  - El servidor resuelve el rol con `COALESCE(job_role, role)`.
  - Cocina requiere al menos una sucursal asignada.
- `/iniciar-sesion` es la única pantalla visible de autenticación.
  - Se retiraron los formularios visuales de “Código de caja” en `/caja` y “Código de personal” en `/sucursales`.
  - Se conserva el endpoint interno de códigos heredados para compatibilidad temporal, sin UI.
  - Destinos: cliente `/mi-cuenta`, cajero `/caja`, cocina `/caja/cocina`, administrador `/admin`.
- Autorización de servidor:
  - Cocina puede leer pedidos y avanzar `confirmed → preparing → ready`.
  - Cocina no puede cobrar, anular, confirmar pedidos, cancelar, entregar, abrir turnos, gestionar recompensas ni acceder a administración.
  - Cajero y administrador conservan caja; solo administración gestiona catálogo, inventario, personal, finanzas y sucursales.
- Navegación:
  - Cajero: Nueva venta, Pedidos, Ventas del día, Facturas, Turno.
  - Cocina: Cocina.
  - Administrador: operación, gestión, recompensas y acceso a caja/cocina.

### Turnos

- Solo administración abre un turno y elige al cajero y la sucursal.
- Solo administración cierra y concilia.
- El cajero consulta su turno, su sucursal y las ventas asociadas.
- Una venta de caja de un cajero exige turno abierto; las ventas web no dependen de turno.
- El cierre calcula efectivo esperado y diferencia y queda auditado.
- Una cuenta administradora puede abrir un turno propio para operaciones supervisadas.

### Pedidos y cocina

- La sección de caja se llama **Pedidos** y muestra el origen `Web`.
- El tablero de cocina usa roles:
  - Cocina ve Por preparar, En preparación y Listos; no confirma pagos ni cancela.
  - Cajero ve el tablero en modo consulta.
  - Administración conserva las acciones completas.
- Se corrigió el CSS del tablero: columnas contenidas, texto con `overflow-wrap`, acciones que no se salen, scroll horizontal en pantallas pequeñas y acento de “En preparación” con una variable existente.
- Pendiente: los pedidos de caja no tienen estado de preparación propio. Se muestran en ventas/facturas y no se duplican en cocina; unificarlos requiere una cola de tickets con estado, fuera de esta entrega.

### Fidelización

- La búsqueda por cédula o código de membresía ya existía; se conserva con confirmación explícita y sin almacenar la cédula en claro.
- Los sellos se asignan una sola vez por venta pagada; las anulaciones los revierten.
- Nueva página `/admin/recompensas` con indicadores derivados de canjes y sellos reales, actividad por sucursal e historial reciente.

### Productos e inventario

- Productos:
  - Lista con estados visibles: Demo, Inactivo, Sin venta, Sin precio y precio.
  - Formulario por secciones: Identidad, Publicación y precio, Fotografía, Receta.
  - Precio en USD con conversión a centavos.
  - Vista previa del producto y advertencia de receta/precio.
- Inventario:
  - Guía de entrada, venta, merma y transferencia.
  - Unidades legibles (`unidades`, gramos, kilogramos, mililitros, litros).
  - Estados de stock con etiquetas y cantidades con unidad.
  - No se inventan conversiones ni se modifican recetas comerciales.

### Footer

- Se conserva el mapa local, la dirección y el enlace autorizado a Google Maps de #41.
- El enlace de acceso del footer ahora dice “Iniciar sesión”.

## Pruebas ejecutadas

Entorno: base aislada `rosinelda-ops-demo`, 21 migraciones, marca `demo-isolated`, tres cuentas demo.

| Prueba | Resultado |
| --- | --- |
| `lint` | Pasa |
| `typecheck` | Pasa |
| `test` | 42/42 |
| `test:migrations` | 7/7; 21 migraciones |
| `db:verify-fresh` | 21 migraciones, 69 tablas, 0 FK |
| `release:check` demo | `warning`/0, 21 migraciones, 1 admin, 1 cajero, 1 cocina |
| `build` | Pasa, 45 rutas |
| `test:login --demo` | Cliente, cajero, cocina y administrador; destinos y límites |
| `test:staff-navigation` | Administrador, cajero y cocina; 360–1920 px |
| `test:v2-ui` | 390/768/1024/1440; incluye caja, pedidos y cocina |
| `test:pos --demo` | Caja, pagos, facturas, anulación, inventario y concurrencia |
| `test:admin --demo` | Producto, precio USD, receta, inventario y permisos |
| `test:customer --demo` | Cliente, cédula, venta, sello y anulación |
| `test:checkout --demo` | Pedidos web, transiciones, cocina y aislamiento |
| `test:finance --demo` | Turno de administrador, venta, cierre y conciliación |
| `test:staff --demo` | Navegación, permisos, impresión y móvil |
| `test:branches --demo` | Asignaciones y aislamiento por sucursal |
| `test:security --demo` | Origen, sesión revocable, límites y cabeceras |
| `test:redemption --demo` | Canje, idempotencia, inventario y auditoría |
| `test:login-presentation` | Seis anchos, teclado y recuperación |
| `test:catalog` | Catálogo oficial, demo excluido, imágenes |
| `test:integration --demo` | Catálogo, constructor, recetas, carrito e IVA |
| `test:builder-ui` / `test:builder-photo` | Constructor y modo foto |

## Turso y datos sintéticos

- La verificación se hizo contra `rosinelda-ops-demo`; no se escribió en `rosinelda-smart-db`.
- `021_kitchen_role.sql` está preparada y aplicada solo en la base demo.
- No se aplicaron migraciones comerciales, no se crearon cuentas reales y no se modificó `STAFF_CODE_LOGIN`.
- Los datos sintéticos existentes siguen identificados por `environment_markers.profile=demo-isolated`; la procedencia por registro sigue siendo una limitación conocida.
- Para grabar el video falta un seed reproducible de pedidos/turnos/gastos con IDs `demo-*`; no se ejecutó un seed destructivo.

## Bloqueos antes de producción

1. Autorizar respaldo, ventana y migraciones `016-021` en la base comercial.
2. Confirmar la base exacta de Vercel Production.
3. Aprovisionar administrador, cajero y cocina reales por canal privado.
4. Verificar `STAFF_CODE_LOGIN=0` después de comprobar las cuentas.
5. Confirmar precios/recetas oficiales y datos para el video.
6. Verificar Blob y una Preview aislada. La Preview de Vercel está protegida por autenticación y no se pudo probar remotamente sin token/bypass.

No se declara producción lista.
