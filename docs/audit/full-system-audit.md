# Auditoría integral de Rosinelda Smart

Fecha: 11 de diciembre de 2026, Ecuador. Base de código: `origin/main` en `c1fbcc8`. Rama de auditoría: `audit/full-system-quality`. Criterios: VibeThon 2026, Bases oficiales · Reto Rosinelda, pp. 2–5. Véanse [hallazgos](findings.md) y [matriz](vibethon-compliance.md).

## Dictamen

La demo tiene un núcleo transaccional probado en Turso. El catálogo administrativo y las entradas de mercadería faltan. El catálogo de la base operativa tiene 22 productos activos (uno de demostración), y solo uno está marcado como comprable. Los 21 productos oficiales carecen de precio confirmado. El sitio público y el stock automático funcionan, pero el jurado no puede demostrar el ciclo de edición de catálogo, su publicación y reposición desde la aplicación. El uso de Blob y la interacción obligatoria del Vibe Pack también requieren evidencia.

Se revisaron las rutas de tienda, catálogo, constructor, carrito, checkout, cuenta, seguimiento, caja, pedidos, canjes, finanzas y sucursales. El inventario administrativo y el detalle de impresión térmica pertenecen al PR #19. Se aplicaron dos correcciones acotadas: minimizar los datos del seguimiento público con una regresión de navegador y permitir que la verificación del esquema incluya migraciones posteriores sin archivos SQLite.

## Entornos y evidencia

- Se creó una base Turso aislada para auditoría. Se aplicaron las 12 migraciones base y el seed. Después se probaron las dos migraciones 013 y se importó el catálogo oficial sobre ese destino aislado. Resultado: 14 migraciones, 21 productos oficiales, 20 fotos asociadas, cero productos oficiales comprables, cero infracciones de FK. La prueba local efímera en memoria reportó 57 tablas, 4 vistas, 12 migraciones y seed idempotente.
- Las dos bases previas se consultaron en modo lectura. `rosinelda-identity-preview` registraba 001–012 y `013_customer_identity.sql`. `rosinelda-smart-db` registraba 001–012 y `013_catalog_publish.sql`. Ambas devolvieron cero filas en `PRAGMA foreign_key_check`.
- En la [URL de producción](https://rosinelda-heladeria-iota.vercel.app/), `/`, `/catalogo`, `/constructor` y `/caja` respondieron 200, y `/admin` respondió 404. Muestreo único de 0,35–2,01 segundos, incluyendo red y ejecución. Los estados de despliegue privado, variables por entorno, logs, métricas y titularidad del Blob quedaron sin acceso administrativo verificado. El estado HTTP de la caja solo prueba que sirve una página. Vercel mostró los nombres Copa Rosinelda y Sanduches, pero las rutas oficiales `/images/catalog/copa-rosinelda.webp` y `/images/catalog/sanduches.webp` respondieron 404 y el HTML consultado no presentó la etiqueta de precio pendiente. El bundle público y la base publicada no están alineados para esos elementos.
- Playwright generó 42 capturas a 390, 768 y 1440 px y registró desbordamientos, imágenes completadas con error, controles de formulario sin etiqueta y excepciones JS. El muestreo inicial no detectó estos problemas. La matriz incluye rutas privadas que redirigían a login para el visitante anónimo. Las suites de cliente y canje cubren las pantallas autenticadas. Es una revisión de humo, con contraste y tecnologías de asistencia pendientes de auditoría completa.
- Las fotografías se inventariaron localmente: 66 JPG, 5 PNG y 22 MP4; además, dos PDF de marca y una fuente OTF. El PDF del reto tiene seis páginas. Las bases y el SVG adjuntos son referencias visuales y normativas. El SVG de la aplicación conserva el viewBox y la geometría visible del logo.
- El lockfile de producción devolvió cero avisos mediante `npm audit --omit=dev`. El escaneo de 49 recursos públicos/build comprobó cuatro valores privados locales y reportó cero coincidencias. Esa verificación cubre el build auditado, no todo el historial ni los bundles ya desplegados.

## GitHub e integración

Los PR #16, #17, #18 y #19 estaban abiertos y limpios frente a `main` al consultar GitHub. Los PR siguen siendo independientes de esta rama. Los cuatro mostraban calidad/build y despliegue Preview exitosos en GitHub. Puntos compartidos:

| PR | Contenido y decisión de integración |
| --- | --- |
| #16 | Identificación, formulario y código de membresía/cédula en caja. Comparte el checkout y pruebas de clientes/canjes con #19, y la verificación de esquema y la prueba de checkout con esta auditoría. Mantener confirmación de identidad y comprobar compatibilidad con clientes previos. |
| #17 | Importación oficial y filtro de productos comprables. Comparte consultas de caja con #19. Integrar el filtro tanto en lectura como en cobro; incluir assets del catálogo en el mismo despliegue. |
| #18 | Modo «Realista» implementado con elementos SVG, filtros y gradientes. Conservar la versión clásica. Tratar el paso a fotos como trabajo visual independiente; el constructor es un extra en las bases. |
| #20 | Abierto durante la auditoría. Alternativa a #17: separa Sanduches de Helados, oculta el demo del catálogo público y añade un marcador ilustrativo para Mocaccino. La migración 013 de catálogo es idéntica en ambos PR. Su importación aislada dio 21 productos, 8 categorías, cero comprables y cero infracciones de FK. Consolidar un solo catálogo antes de integrar, y probar el flujo con los assets en Vercel. |
| #19 | Separa navegación y módulos del personal e incorpora inventario de lectura y formatos de impresión. Conserva la autorización de servidor. No habilita entradas de mercadería. La auditoría de PR revisó diff y la validación local anterior de los tres tamaños en esa rama. |

Los sufijos de las dos migraciones 013 difieren y son su identidad: el migrador ordena los nombres y los registra completos. Conserva ambos nombres ya aplicados. Se reprodujeron ambos órdenes de actualización en memoria, la reaplicación y la instalación base con las dos extensiones en Turso aislado. Las migraciones afectan tablas distintas. Al combinar PR, ajustar su verificador a las dos extensiones, conservar el baseline de 12 y usar 014 o superior para trabajo nuevo. Evitar filtros de CI o runbooks que dedupliquen por prefijo.

## Pruebas y cobertura específica

Las suites remotas se ejecutaron secuencialmente para evitar que las pruebas que modifican las mismas existencias se interfieran. La pasarela es simulada. Las pruebas de doble solicitud y competencia por stock de POS cubren concurrencia e idempotencia. El escenario de reposición por anulación lo valida contra los movimientos de stock. El rechazo de pago deja un intento registrado sin factura; el rollback de canje se comprueba con stock insuficiente. El reintento cubierto es el reenvío de la misma clave. Sigue pendiente inyectar un corte real de transporte después de confirmar, y comprobar dos identidades distintas con rol cajero, dado que la autenticación actual tiene una sola identidad fija de cajero. Véase el resultado por comando en la sección final.

## Antes de producción y del pitch

1. Terminar y demostrar CRUD de catálogo/recetas, ajuste autorizado de IVA y entradas auditadas de inventario por sucursal. Confirmar precios y recetas comerciales con la fuente o documentar los valores ficticios para el jurado.
2. Integrar las ramas con una instalación limpia; repetir la venta, anulación, reportes y seguimiento público en Preview. Verificar las fotografías y su origen Blob. Conciliar cuál guía y qué microinteracción constituyen el Vibe Pack oficial de este reto.
3. Revisar la sesión de personal y la política de datos exclusivamente ficticios antes de admitir usuarios externos. Validar con el propietario las variables separadas, logs y activos de Preview y producción. Preparar accesos de jurado limitados al entorno de demo.
4. Grabar el pitch de 2–4 minutos en la URL productiva autorizada. Mostrar catálogo y caja en móvil/escritorio, mapa de datos, venta completa, factura, inventario y reporte. Reservar un tramo para la interacción Vibe Pack y explicar el uso de IA.

## Resultado por comando

| Comando | Resultado |
| --- | --- |
| `lint`, `typecheck`, `test`, `build` | Pasan; 19 pruebas unitarias. |
| `db:verify-fresh`, `check:client-secrets` | Pasan, sin infracciones de FK ni coincidencias con los secretos revisados. |
| `test:catalog` de #17 | Pasa en la base Turso aislada con ambos 013 y el SQL oficial. |
| `test:builder-ui`, `test:integration` | Pasan; interacción, teclado y precios de Turso. Copa de vainilla con chispas: 325 centavos. |
| `test:pos`, `test:branches`, `test:finance`, `test:security` | Pasan contra Turso aislado. |
| `test:checkout`, `test:redemption` | Pasan; incluye la regresión de datos excluidos del seguimiento. |
| `test:customer` con catálogo importado | Falla en caja por las dos Copas Rosinelda visibles, incluida la oferta a $0,00. Véase CAT-02. |
| `test:customer` con catálogo base | Pasa al ocultar temporalmente los 21 productos oficiales en la base aislada. Se restauraron al terminar. |
