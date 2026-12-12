# Análisis competitivo de UX — Rosinelda Smart

Fecha: 2026-12-11. Objetivo: identificar oportunidades de UX para Rosinelda Smart inspirándonos en buenas prácticas, **sin copiar código, imágenes, componentes ni textos** de la competencia.

Fuentes estudiadas:

- Repositorio de referencia: `esteban-dcp/rosinelda-os` (README y estructura).
- Sitio de producción: `https://rosinelda.siramong.qzz.io` (SPA; el shell se renderiza en cliente, solo se pudo leer su estructura pública).

> **Nota metodológica:** este análisis se basa en la **documentación** del repositorio de referencia (README muy detallado que describe módulos, reglas y pruebas) y en la estructura del sitio. No se inspeccionó su código fuente, sus fotografías ni sus componentes: solo se observó la descripción pública. Las capturas del competidor referidas en su README no se visualizaron.

---

## 1. Qué observé realmente (evidencia)

Del README de `rosinelda-os` (información que ellos mismos documentan):

| Área | Lo que documenta la competencia |
| --- | --- |
| Sitio público | Menú y promociones desde BD, SEO (`sitemap`, `robots`, JSON-LD), contacto y mapa. |
| POS | Carrito, cliente, efectivo con vuelto, tarjeta (rechazo con `0000`), transferencia, descuento manual con tope por rol. |
| Facturas | Listado con filtros, detalle imprimible (ticket 80 mm), anulación con motivo (solo admin), **QR de demostración** en la factura. |
| Catálogo | CRUD admin con foto (Vercel Blob → WebP). |
| Inventario | Insumos, alerta de stock bajo, ingresos/ajustes, ledger, recetas y **reposición sugerida** (consumo medio 14 días + cobertura). |
| Promociones | Porcentaje o monto fijo por producto/categoría/todo, vigencia, visibilidad en el sitio. |
| Cocina | **Pantalla de cocina** con estados de preparación (en preparación → listo → entregado). |
| Resumen | Ventas del día, más vendidos, forma de pago, stock bajo, ventas por hora; **«Helado del día»** (sabor más vendido 7 días). |
| Fidelidad | Programa de puntos (10 compras = 1 helado gratis), canje atómico, tarjeta de progreso en POS. |
| Accesibilidad | Pruebas con axe-core (WCAG 2 A/AA, claro/oscuro, móvil/escritorio) y **test de contraste AA** de la paleta. |
| Marca | Tokens «Vibe Pack» (3 colores), **micro-animación del logo** (`LogoReveal`), Open Sans (respaldo de Myriad Pro). |
| Tema | **Claro y oscuro** con una sola definición de tokens. |
| PWA | `manifest`, service worker real, `/offline`. |
| API pública | `/api/health`, `/api/public/menu`, `/api/public/promotions` (solo lectura, con caché). |
| Pruebas | 755 unitarias + 30 E2E Playwright contra producción + integridad de BD (`db:verify`, 10 reglas). |
| Arquitectura | Next.js 16 + Drizzle + Turso + Vercel Blob; venta atómica, idempotencia, concurrencia, snapshot de precios. |

## 2. Qué funciones ya tiene Rosinelda Smart

| Función | Rosinelda Smart | Competencia |
| --- | --- | --- |
| Landing comercial | ✅ (hero, club, story, PWA) | ✅ sitio público |
| Catálogo público | ✅ (categorías, detalle, fotos) | ✅ |
| Constructor de helado | ✅ (SVG + capas fotográficas) | ⚠️ no lo documenta como tal |
| Carrito y checkout | ✅ (pedidos en línea, tracking) | ✅ (POS, sin checkout público explícito) |
| Caja / POS | ✅ (efectivo/tarjeta/transferencia, vueltos, facturas, anulaciones) | ✅ |
| Facturación interna | ✅ (series, anulación con reposición) | ✅ |
| Inventario | ✅ (ingredientes, movimientos, stock por sucursal) | ✅ (más avanzado) |
| Promociones | ✅ (catálogo + caja) | ✅ (más configurable) |
| Fidelidad | ✅ (10 sellos = recompensa) | ✅ (puntos) |
| Dashboard financiero | ✅ (turnos, gastos, export CSV/PDF) | ✅ (resumen) |
| **Multi-sucursal** | ✅ (sucursales, asignaciones) | ❌ (una sola) |
| Cuentas de clientes | ✅ (registro, sesión, pedidos, recompensas) | ⚠️ parcial |
| Pantalla de cocina | ❌ | ✅ |
| Reposición sugerida | ❌ | ✅ |
| QR en factura | ❌ | ✅ |
| Helado del día | ❌ | ✅ |
| Tema oscuro | ❌ | ✅ |
| Test de contraste AA | ❌ | ✅ |
| Micro-animación de marca | ❌ | ✅ |
| API pública de menú | ❌ (solo `/api/sucursales`) | ✅ |
| Pruebas E2E/a11y automatizadas | ⚠️ (Playwright puntual, sin axe) | ✅ |

## 3. Problemas propios detectados en Rosinelda Smart

1. **No hay vista de cocina**: los pedidos en línea se gestionan desde la caja, sin una pantalla dedicada que muestre los pedidos por estado y por sucursal.
2. **Sin reposición sugerida**: el inventario muestra saldos, pero no propone cuánto reponer según consumo.
3. **Sin QR en facturas**: la factura es texto plano; un QR de demostración (verificación/consulta) aportaría credibilidad al flujo.
4. **Sin «helado del día»**: la landing no explota el dato de producto destacado/ventas para una recomendación dinámica.
5. **Sin tema oscuro**: puede incomodar en entornos con poca luz (caja nocturna).
6. **Sin verificación de contraste automatizada**: no hay test que garantice AA de la paleta.
7. **Marca estática**: el logo no tiene una micro-animación de identidad (opcional, de bajo riesgo).
8. **API pública limitada**: no expone un menú JSON para integraciones.
9. **Accesibilidad no medida**: no hay auditoría automatizada con axe-core.

## 4. Oportunidades originales propuestas (sugerencia)

Priorizadas por valor / esfuerzo y alineación con VibeThon. Todas son **propias** (no copian la interfaz del competidor):

| # | Mejora | Valor | Riesgo | Dónde |
| --- | --- | --- | --- | --- |
| 1 | **Pantalla de cocina por sucursal** (estados visuales claros: pendiente → en preparación → listo → entregado) | Alto | Medio | `/caja/cocina` (nueva vista sobre los pedidos existentes) |
| 2 | **Estados de preparación más claros** en el tracking público del cliente | Alto | Bajo | `pedido/[code]` |
| 3 | **Sugerencia de reposición** (consumo medio + cobertura, a partir de `inventory_balances`) | Alto | Medio | `/admin` o inventario |
| 4 | **QR de demostración en facturas internas** | Medio | Bajo | `caja/facturas/[id]` |
| 5 | **Helado del día** (producto destacado dinámico, configurable) | Medio | Bajo | landing + catálogo |
| 6 | **Promociones configurables desde administración** (ya hay modelo; falta UI admin) | Alto | Medio | `/admin` |
| 7 | **Micro-animación de marca** (logo se arma por colores al cargar) | Bajo | Bajo | `brand-logo` |
| 8 | **Test de contraste AA + auditoría axe-core** | Medio | Bajo | `tests/` |
| 9 | **Tema oscuro** (tokens) | Medio | Medio | `globals.css` |

## 5. Priorización recomendada

1. **Cocina + estados de preparación** (impacto directo en la operación real y diferenciador frente al sitio público).
2. **Reposición sugerida** (convierte el inventario en herramienta proactiva).
3. **Promociones configurables** (cierra el circuito catálogo → caja → sitio).
4. **QR de factura + helado del día** (mejoras de credibilidad y conversión de bajo riesgo).
5. **Accesibilidad medida (contraste + axe)** antes que animaciones o tema oscuro.

## 6. Qué conviene NO copiar

- No adoptar Drizzle solo por imitar (nuestra capa de datos con SQL manual funciona y no hay motivo para migrar).
- No reconstruir la interfaz del competidor (grid, tarjetas, colores idénticos).
- No importar sus assets, fotografías, textos ni credenciales de demo.
- No abandonar la multi-sucursal (es una ventaja nuestra) ni el constructor (nuestro diferenciador).

## 7. Distinción evidencia vs. sugerencia

- **Evidencia observada**: secciones 1 y 2 (lo que documenta el competidor y lo que ya existe en nuestro código).
- **Sugerencia**: secciones 4 y 5 (oportunidades y priorización, son propuestas del autor, no copia).

---

*Documento de análisis; no contiene código copiado ni recursos de la competencia.*
