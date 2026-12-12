# Auditoría visual final de Rosinelda Smart

Base: `origin/main` en `4f7c51c`, con los PR #35 y #36 fusionados. Se revisó el candidato local con Turso aislado y se compararon las rutas públicas de producción sin iniciar sesión allí. Las cifras de administración en las capturas son las que devolvió la base de prueba.

## Estado por pantalla

| Área | Rutas comprobadas | Resultado |
| --- | --- | --- |
| Portada, navegación, Club, contacto y pie | `/` | Marca, accesos y composición existentes. La portada distingue el entorno demo local. |
| Carta y ficha | `/catalogo`, `/catalogo/copa-rosinelda` | Secciones y ficha reales, sin imágenes rotas en la matriz. |
| Constructor y cesta | `/constructor`, `/carrito`, `/checkout` | Modos foto y clásico, variaciones, carrito y cálculo verificados por las suites existentes. Checkout auditado sin enviar pedidos. |
| Seguimiento | `/pedido/PED-NODATA` | El enlace inexistente conserva HTTP 404 con un mensaje, un único `main` y acciones de recuperación. |
| Acceso y registro | `/iniciar-sesion`, `/registro` | El formulario aparece primero en la experiencia móvil; sección demo secundaria y estado deshabilitado explícito. |
| Club de cliente | `/mi-cuenta`, `/mis-pedidos`, `/mis-recompensas` | Capturas con cuenta de prueba existente. Sin crear clientes nuevos. |
| Administración | `/admin`, `/admin/productos`, `/admin/inventario`, `/admin/empleados`, `/admin/finanzas`, `/sucursales` | Datos de prueba reales, gráficos/estados existentes y filtros. Se simplificó el texto del formulario de personal. Categorías se revisó dentro de Productos. |
| Operación | `/caja`, `/caja/ventas`, `/caja/facturas`, `/caja/pedidos`, `/caja/cocina`, `/caja/turno`, `/caja/canjes` | Interfaz de trabajo y adaptación a tableta. No se realizaron cobros, cambios de estado ni anulaciones. |

150 vistas locales en 360, 390, 768, 1024, 1440 y 1920 px. Ocho vistas adicionales de producción a 390 y 1440 px, correspondientes a portada, login, catálogo y constructor. La matriz final registró cero desbordamientos del documento, cero imágenes rotas detectadas y un `main` por vista. Los seis HTTP 404 son el caso de seguimiento inexistente. Es una inspección de navegador, no una medición de Core Web Vitals de campo.

## Hallazgos corregidos

| Ruta y reproducción | Antes | Después |
| --- | --- | --- |
| `/iniciar-sesion` · 390 px. Abrir en móvil. | El campo de usuario quedaba a unos 766 px del borde superior. El preámbulo repetía la explicación del acceso y el logo público. | El campo se ve en el primer pantallazo. El estado de demos deshabilitadas conserva contraste y explica que necesitan una vista previa autorizada. Los fallos de demo se anuncian junto a sus botones. |
| `/pedido/PED-NODATA` · 390 px. Abrir un enlace inexistente. | Error genérico de Next.js, sin landmark principal ni salida específica. | Un `main`, texto de recuperación y enlaces hacia Inicio y Mis pedidos, manteniendo el estado 404. |
| `/admin/empleados` · 390 px. Abrir Personal como administrador. | El encabezado y el formulario mostraban variables de entorno y términos de implementación. | El texto describe la tarea de asignar roles y sucursales. |

## Accesibilidad y movimiento

Playwright verificó tabulación entre usuario, contraseña y visibilidad, control de 44 px, anuncio de error del formulario, botón ocupado y movimiento reducido. Los estados de carga y error del login se probaron con una respuesta simulada en navegador, sin enviar credenciales. Las suites V2 y de constructor verifican teclado, filtros, movimiento reducido, cambios de capas, copa/cono, coberturas y carrito. Se conservaron las transiciones existentes en caja y los valores estáticos de los indicadores financieros.

Se aplicaron jerarquía y densidad de [Impeccable](https://github.com/pbakaus/impeccable), movimiento funcional de [Emil Kowalski](https://github.com/emilkowalski/skills) y revisión de identidad en navegador de [Taste Skill](https://github.com/Leonxlnx/taste-skill). Se consultaron como referencias, sin instalar ni incorporar sus paquetes. [Rosinelda OS](https://github.com/esteban-dcp/rosinelda-os) se revisó como referencia competitiva de alcance.

## Pruebas y límites

- ESLint, TypeScript, build y 27 pruebas unitarias aprobados.
- Aprobadas las suites `test:v2-ui`, `test:builder-ui`, `test:builder-photo` y `node scripts/test-login-presentation.mjs`.
- `test:login` requiere `DEMO_CLIENT_*`, `DEMO_CASHIER_*` y `DEMO_ADMIN_*` privados. La configuración aislada disponible tenía las banderas de demo, pero carecía de esas credenciales. Los tres botones estaban deshabilitados en el sitio público y en el local auditado. Las páginas internas se validaron con los accesos de prueba existentes de caja/personal y la cuenta de cliente existente, sin sustituir la prueba de login automático.
- Quedan fuera de esta matriz la expiración real de sesión, la cuenta desactivada, fallos de carga de imágenes, errores de escritura de inventario y anulaciones. La [procedencia de datos de prueba](../contracts/demo-data-provenance.md) mantiene su alcance de backend. Las estimaciones de contraste no equivalen a una certificación WCAG.

## Capturas

| Antes | Después |
| --- | --- |
| [Login móvil](./visual-release-final/login-antes-390.webp) | [Login móvil](./visual-release-final/login-despues-390.webp) |
| [Seguimiento inexistente](./visual-release-final/404-antes-390.webp) | [Seguimiento inexistente](./visual-release-final/404-despues-390.webp) |

