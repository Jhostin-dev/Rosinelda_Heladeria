# Cumplimiento VibeThon — estado verificable

Fuente interna: requisitos ya documentados en `docs/audit/vibethon-compliance.md` y README. No se dispone de una versión nueva del reglamento en esta entrega; cualquier cambio oficial debe contrastarse con el material del organizador.

| Requisito | Evidencia | Estado |
| --- | --- | --- |
| Web pública responsive | `test:v2-ui`, capturas 390/768/1024/1440; landing, catálogo, constructor, cuenta | Cumplido en build aislado |
| Catálogo CRUD | `/admin/productos`, `test:admin`; 21 oficiales sin precio | Cumplido el CRUD; venta oficial pendiente de precios |
| Caja | `/caja`, `test:pos`, `test:customer` | Cumplido |
| IVA | `test:integration`, `test:pos`, ticket promedio | Cumplido |
| Pagos simulados | Efectivo, tarjeta y transferencia; rechazo y reintento | Cumplido |
| Facturas internas | PDF/formatos, serie, anulación | Cumplido; no es factura SRI |
| Inventario | Entradas, mínimos, recetas, mermas, transferencias y movimientos | Cumplido en aislado |
| Entradas de stock | `/admin/inventario`, `test:admin` | Cumplido |
| Dashboard | Ventas, métodos, productos, gastos, turnos, canjes, alertas | Cumplido |
| Roles y cuentas individuales | Login automático, scrypt, sesiones, empleados | Cumplido en aislado |
| Demo cliente/cajero/admin | Botones y endpoints aislados, marca demo | Cumplido en local aislado; Preview pendiente |
| Turso | Base comercial y aislada; integridad verificada | Cumplido; migraciones comerciales pendientes |
| Vercel | Producción responde; rutas públicas OK | Parcial: commit/variables no verificables; migraciones pendientes |
| Vercel Blob | Código con validación JPEG/PNG/WebP ≤ 3 MiB | No verificado en despliegue |
| Datos ficticios | Seeds, fixtures de suites, marca demo | Cumplido en aislado |
| README | Existe y documenta stack, migraciones y pruebas | Cumplido; actualizado con release |
| Mapa de base de datos | `docs/database.md` | Cumplido |
| Credenciales demo seguras | Configuración privada + marcador + host | Cumplido; no hay Preview desplegada |
| Vibe Pack | Logo/paleta presentes; versión oficial de microinteracción no confirmada | No verificado / decisión del propietario |
| Microinteracción obligatoria | No hay confirmación de cuál es la exigida | Bloqueo de cumplimiento |
| Pitch | `docs/release/pitch-script.md` preparado | Guion listo; grabación pendiente |
| Precios/recetas oficiales | 21 productos activos sin precio, no comprables | Bloqueo de venta real |
| APIs externas de pago | No se consumen; todo simulado | Cumplido |

## Bloqueos de admisión

1. Confirmar la versión y evidencia del Vibe Pack/microinteracción.
2. Completar migraciones comerciales y cuentas reales si la evaluación usará Production.
3. Crear y verificar una Preview demo si el jurado probará los botones.
4. Confirmar Blob en el entorno de demostración.
5. Confirmar precios/recetas oficiales o mantener explícitamente el modo “precio por confirmar”.
6. Grabar el pitch en una URL autorizada.

No se declara cumplimiento total de VibeThon mientras estos puntos sigan abiertos.
