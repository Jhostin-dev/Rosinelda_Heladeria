# Preparación de producción

## Dictamen

El **código de `main`** está verificado en local con build de producción y base aislada. La **producción no está lista para operar el nuevo login de personal** porque la base comercial solo tiene migraciones 001–015 y no tiene cuentas individuales. No se declara producción lista.

## Componentes verificados

- Login único con cliente/cajero/administrador y rol resuelto en servidor.
- Cuentas individuales de personal, scrypt, sesiones revocables, desactivación y rotación.
- Caja, facturas, anulación, inventario, mermas, transferencias, cocina y dashboard.
- Constructor, catálogo, carrito, checkout, clientes, fidelización y canjes.
- Migraciones 001-021 en base limpia y ensayo 016-021 sobre una copia real de producción.
- CI de `main` y suites E2E en entorno aislado.
- Web pública y rutas API de producción en modo lectura.

## Bloqueos reales

1. **Migraciones comerciales 016-021 pendientes.** Sin ellas no existen `staff_sessions`, `staff_accounts`, `environment_markers`, mermas, transferencias, historial de categorías ni el rol de cocina.
2. **Sin cuentas individuales comerciales.** Aunque se migre, el login unificado de personal seguirá sin funcionar hasta ejecutar `provision:staff` para un administrador y un cajero.
3. **Base de producción no confirmada desde Vercel.** La inspección fue sobre `rosinelda-smart-db`, pero no hay Vercel CLI/token para leer `TURSO_DATABASE_URL` de Production.
4. **Commit desplegado no verificado.** El comportamiento coincide con #36, pero no se pudo leer el commit de Vercel.
5. **Preview demo no desplegada.** La base aislada existe; falta un Preview de Vercel con variables propias.
6. **Blob no verificado.** No hay almacén/token accesible ni prueba de carga real.
7. **Precios y recetas oficiales pendientes.** Los 21 productos oficiales siguen no comprables.
8. **Vibe Pack y microinteracción no confirmados.** Requieren decisión del propietario.

## Riesgos

- Aplicar 016-021 en producción sin respaldo ni ventana controlada.
- Activar `STAFF_CODE_LOGIN=0` antes de comprobar cuentas y recuperación.
- Apuntar una Preview demo a la base comercial.
- Usar la marca `demo-isolated` en una base con datos reales.
- Habilitar Blob sin límites ni permisos correctos.
- Presentar precios de demostración como precios oficiales.
- Depender de una sola cuenta de administrador sin recuperación documentada.

## Criterios de terminado

| Criterio | Estado |
| --- | --- |
| Main consistente y CI | Cumplido |
| Build | Cumplido |
| Migraciones 001-021 en limpio y ensayo sobre copia real | Cumplido |
| Base comercial migrada | Pendiente de autorización |
| Login cliente en local aislado | Cumplido |
| Login cajero/administrador con cuentas individuales en local aislado | Cumplido |
| Cuentas comerciales aprovisionadas | Pendiente de autorización |
| Permisos/sesiones | Cumplido en pruebas; producción pendiente de migración |
| Demo aislada local | Cumplido |
| Preview demo en Vercel | Pendiente de configuración |
| Catálogo/constructor/carrito | Cumplido |
| Caja/facturas/inventario/cocina/dashboard | Cumplido en aislado |
| Blob | No verificado |
| E2E y seguridad | Cumplido en aislado; producción no probada con escrituras |
| Documentación | Actualizada |
| Pitch | Guion preparado; grabación pendiente |

## Decisiones del propietario

1. Autorizar ventana y respaldo para aplicar 016-021 en producción.
2. Entregar por canal privado las credenciales del administrador y cajero iniciales (no por README, chat público ni variables `NEXT_PUBLIC_`).
3. Confirmar la base de datos exacta de Production en Vercel.
4. Decidir si se crea un Preview demo con Blob propio.
5. Confirmar precios/recetas oficiales o mantener los 21 productos no comprables.
6. Definir Vibe Pack, microinteracción y fecha de grabación del pitch.
