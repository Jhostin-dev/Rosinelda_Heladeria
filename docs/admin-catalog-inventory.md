# Administración de productos e inventario

## Dependencias y despliegue

La rama usa la navegación y el panel administrativo del PR #19 como base e incorpora los commits del catálogo definitivo del PR #20. El PR #17 comparte la misma migración 013 de publicación y propone otra versión del catálogo. Conserva una sola versión del catálogo. El PR #16 puede incorporar su propia migración 013 de identidad, con nombre distinto. Los cambios de constructor del #18 y de privacidad/auditoría del #21 se integran por separado. Conserva la comprobación de precios del checkout y las modificaciones de inicialización de las pruebas al resolver cambios solapados.

Aplica las migraciones con `npm run db:migrate` en la base autorizada antes de habilitar el panel. `015_admin_catalog_inventory.sql` añade el historial de productos, comprobantes de entrada, mínimos por ingrediente y sucursal y una vista de alertas. Los movimientos previos, pedidos y facturas se conservan. El comparador por defecto sigue siendo 100 g o 5 para las demás unidades.

## Operación

- `/admin/productos`: lista, alta y edición de nombre, descripción, categoría, precio en centavos y foto principal. Para marcarlo comprable, registra un precio positivo y al menos un ingrediente con cantidad entera por unidad vendida. La desactivación retira el producto de caja y catálogo. El historial muestra los veinte cambios recientes y las ediciones simultáneas usan revisiones para evitar sobrescrituras.
- `/admin/inventario`: elige una sucursal activa en la navegación, registra una cantidad entera positiva en la unidad del ingrediente y agrega el motivo o referencia. Los reintentos de la misma solicitud producen un solo movimiento. Configura un mínimo por sucursal e ingrediente; este mínimo también se usa en el resumen de caja. Registra mermas con motivo y transfiere existencias a otra sucursal autorizada en una transacción que crea salida y entrada; ambas operaciones rechazan stock insuficiente y quedan auditadas.
- `/admin/productos` incluye la gestión de categorías: alta, activación y desactivación con historial. Desactivar una categoría retira sus productos de caja y catálogo sin borrar productos ni historial.
- Los formularios requieren sesión administrativa y una organización activa. Las entradas y mínimos verifican el acceso a la sucursal dentro de la transacción. El catálogo y los ingredientes se comparten entre los locales del negocio conforme al esquema existente.

## Fotografías

Configura `BLOB_READ_WRITE_TOKEN` en el servidor con un almacén público autorizado de Vercel Blob. Las cargas aceptan JPEG, PNG o WebP estáticos de hasta 3 MiB, comprueban el contenido decodificado y se guardan como WebP. La ruta se deriva del contenido normalizado para reutilizar imágenes idénticas. El reemplazo cambia la referencia principal sin borrar objetos ni fotos del historial. Si Blob no está configurado, el formulario permite asociar o reemplazar la imagen con un archivo de la galería incluida. La carga a Blob requiere una comprobación operativa con credenciales autorizadas.

## Reproducir la aceptación

Prepara una base independiente llamada `rosinelda-admin-demo` en Turso, configura sus variables privadas y ambos códigos de personal en `.env.local`, y ejecuta:

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed -- --demo
npm.cmd run import:catalog -- --yes
npm.cmd run dev -- --hostname 127.0.0.1 --port 3945
```

En otra terminal del mismo worktree:

```powershell
npx.cmd playwright install chromium
npm.cmd run test:catalog
npm.cmd run test:admin -- --demo http://127.0.0.1:3945
```

La prueba crea productos e insumos ficticios en Turso. Comprueba la edición de precios, un checkout iniciado antes del cambio, el descuento de receta, la factura, la desactivación, la duplicación de solicitudes, el stock insuficiente y los permisos. Configura `ADMIN_SCREENSHOTS_DIR` para capturar móvil, tablet y escritorio. Ejecuta `npm run db:verify-fresh` para verificar esquema y seed en memoria.
