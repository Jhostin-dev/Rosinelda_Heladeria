# Sucursales y permisos

## Auditoría inicial

El PR #6 de identidad visual ya está fusionado en `main`. La rama `feat/branch-permissions` parte de `feat/official-branding` para que su diff contenga solo los cambios multisucursal; el PR de esta fase se abre contra `main` sin copiar los commits de identidad.

Turso ya tenía las migraciones `001` a `004`, el directorio `staff_users`, caja, facturas, ventas, inventario y fidelización. El inventario y las ventas del punto de venta estaban modelados para un único local. La migración `005_branches.sql` agrega organización, sucursales, membresía, asignaciones y auditoría de asignaciones. Conserva las filas anteriores.

## Plan de integración

| PR | Alcance |
| --- | --- |
| A | Modelo organizacional, dos locales ficticios, panel del personal, asignaciones y control de acceso del servidor. |
| B | Asociación de ventas al local, catálogo de caja y búsqueda, inventario por sucursal y turnos de caja. **Implementado** con las migraciones `011` y `012`. |
| C | Dashboard administrativo, gastos, reportes mensuales y exportaciones CSV/PDF. **Implementado** en `/admin/finanzas`; los reportes se etiquetan como administrativos de demostración. |
| D | Cuentas de clientes, pedidos, historial y canje de recompensas. Validar titularidad, saldo, disponibilidad e inventario dentro de las transacciones del servidor. |

Este PR entregó **A**. Las fases posteriores B, C y D ya están fusionadas en `main`. La migración `006_customer_accounts.sql` pertenece al PR #8 de clientes; la caja multisucursal y las finanzas usan `011_branch_sales.sql` y `012_shifts_expenses.sql`. Las próximas migraciones deben usar `013_*` o posterior.

## Acceso y operaciones

- `/sucursales` reutiliza la sesión de personal con la cookie HttpOnly existente. Administración consulta todos los locales de su organización y asigna o retira acceso de cajeros desde la ficha del local. El cajero solo consulta sucursales activas asignadas y no recibe el padrón de personal.
- El servidor obtiene personal activo, rol y organización a partir de la sesión y Turso. Un identificador enviado por el navegador solo identifica el local solicitado, no concede acceso. Las claves foráneas compuestas bloquean asignaciones entre organizaciones.
- La asignación y su evento de auditoría se guardan en una transacción. Repetir el mismo estado no crea un evento adicional. Retirar acceso conserva el registro de la asignación con estado inactivo.
- La caja permite operar cualquier sucursal activa asignada. El servidor valida cada cobro, factura, turno y reporte con `canUseBranch`; el identificador del navegador nunca concede acceso. Las ventas guardan `orders.branch_id` y descuentan el inventario de esa sucursal.

## Coordinación con el PR #8 (clientes)

- `006_customer_accounts.sql` ya está aplicada en la base compartida de demostración. No se renombra ni se elimina.
- La fase A no modifica las tablas de cuentas de cliente. La integración de ambas ramas requiere resolver manualmente `app/api/caja/route.ts`, `lib/pos/sales.ts`, `db/demo.sql` y `components/site-footer.tsx`.
- La caja conserva la búsqueda de clientes por código de membresía y ahora valida la sucursal solicitada.
- La atribución de ventas e inventario por local se implementó con `011_branch_sales.sql`; los turnos y gastos usan `012_shifts_expenses.sql`. Consulta la [guía financiera](finance.md).

## Reproducir

En una base de demostración con `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `POS_ADMIN_CODE` y `POS_CASHIER_CODE` configurados en privado:

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run dev
```

Abre `/sucursales` y usa el código del rol que quieras probar. Con Next.js activo, ejecuta:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:branches -- --demo http://localhost:3000
```

La prueba usa cuentas ficticias. Habilita Local 2 de forma temporal al cajero de demostración, verifica su revocación y conserva únicamente los eventos de auditoría. La prueba cruzada de claves foráneas se revierte.

## Diseño de la interfaz

Las guías oficiales de [Impeccable](https://github.com/pbakaus/impeccable), [Emil Kowalski Skills](https://github.com/emilkowalski/skills) y [Taste Skill](https://github.com/Leonxlnx/taste-skill) se revisaron e instalaron en la carpeta de trabajo con el instalador de skills de Codex. Se aplicaron, respectivamente, jerarquía y estados para herramientas operativas, transiciones breves con movimiento reducido, y revisión de composición en navegador. El panel conserva Open Sans, el SVG y la paleta oficial. No se activaron hooks ni se ejecutaron los instaladores de terceros.
