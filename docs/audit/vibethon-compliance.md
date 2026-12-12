# Matriz de cumplimiento VibeThon 2026

Fuente primaria: «VibeThon 2026 · Bases oficiales · Reto Rosinelda», IEEE Computer Society UTN SBC, pp. 2–5. Estado de `origin/main` auditado y distinción de PR independientes. Las bases disponen que los ocho módulos operativos y los dos elementos del Vibe Pack son condiciones de admisión.

| Módulo | Requisito oficial | Estado y evidencia | Prueba / riesgo / acción |
| --- | --- | --- | --- |
| 1. Catálogo | Alta, edición, desactivación, precio, categoría e imagen; precios en caja. | Incompleto. Catálogo de lectura en `lib/catalog.ts`; importación en #17 y alternativa corregida en #20. 21 oficiales en datos de prueba con precio pendiente. | SQL y prueba de catálogo aislados. Riesgo de admisión alto. Implementar administración y comprobar cambio inmediato y permisos. |
| 2. Punto de venta | Productos, cantidades, descuentos, IVA y totales exactos. | Funcional con datos demo. `components/pos/checkout.tsx` y `lib/pos/sales.ts`. El IVA se lee de `tax_rates`; falta control administrativo UI específico. | POS y cálculo de centavos; riesgo medio por configuración y oferta limitada. |
| 3. Pago simulado | Efectivo, tarjeta y transferencia con intentos registrados y rechazo sin venta cerrada. | Funcional en caja demo. `payments`, `payment_attempts` y `pos_payment_details`. | POS verifica vuelto, aprobación/rechazo, referencia e idempotencia. Riesgo bajo en el alcance de caja. |
| 4. Facturación | Secuencia única, cliente, detalle, impuestos, impresión, anulación con reposición. | Funcional en demo. `invoices`, `invoice_voids`, `/caja/facturas/[id]`. #19 incorpora formatos térmicos y A4. | POS verifica factura, rechazo, anulación y devolución de stock. La validación térmica es PDF en #19; impresión física pendiente. |
| 5. Inventario | Insumos, stock actual/mínimo, entrada, salida por receta, alertas y movimientos. | Incompleto. Stock por sucursal, recetas y movimientos automáticos en Turso. #19 añade consulta administrativa, sin entrada. | POS, canjes y pedidos cubren stock, reversión y rechazo. Riesgo de admisión alto; añadir entradas y mínimos gestionables. |
| 6. Panel de gestión | Ventas del día, productos más vendidos, insumos bajos y total por tipo de pago. | Operativo con demo en caja y finanzas; #19 lo separa en rutas. | Suites POS y finanzas. Verificar conciliación y fecha contable para operaciones que cruzan medianoche. |
| 7. Roles | Login de administrador/cajero; cajero vende y consulta. | Parcialmente demostrado. SSR y API restringen finanzas y sucursales; no hay funciones de edición de catálogo o inventario para demostrar el permiso negativo específico. | Pruebas de sucursales, finanzas, seguridad y caja. Añadir permisos a las operaciones administrativas faltantes. |
| 8. Promocional | Presentación pública, catálogo, promociones y contacto; cambios reflejados desde administración. | Parcial. Landing y catálogo leen Turso, promociones activas se consultan desde la base, falta un panel para modificarlas. | Humo local y HTTP de Vercel; riesgo alto. Demostrar sincronización desde UI y contenido real autorizado. |

## Entregables y condiciones transversales

| Condición | Estado / evidencia |
| --- | --- |
| Turso obligatorio | Conexión real demostrada en proyecto y base de auditoría. Aplicación y scripts administrativos restringidos a Turso Cloud. |
| Vercel obligatorio | URL pública accesible. Logs, variables, conexión exacta de ese despliegue y entorno de Preview no comprobados mediante panel administrativo. |
| Vercel Blob | Soporte de URL en código. En repositorio e importación prevalecen assets locales; uso desplegado no demostrado. |
| Logo, paleta e interacción Vibe Pack | Logo SVG presente. Hay guías/paletas distintas entre el trabajo de marca y la documentación del PR #17. Las bases indican que la paleta y la microinteracción concretas se anuncian en el stream. La coincidencia y la interacción exigida requieren confirmación organizativa. |
| Datos test / pagos simulados / APIs externas | Suites con datos ficticios y pagos simulados. Código aplicativo usa rutas propias en los flujos revisados. Las entradas públicas todavía admiten datos reales; la auditoría no inspeccionó registros personales de producción. |
| Repositorio y README | Repositorio público e historial progresivo verificados. README cubre stack, pruebas y mapa enlazado. Códigos privados; falta demostrar el esquema de acceso al jurado. Revisar sección explícita de uso de IA y cómo se entregan credenciales demo. |
| Pitch | No se encontró evidencia de un video final de 2:00–4:00 minutos grabado sobre producción. Debe cubrir frontend, backend/mapa, venta con stock y uso de IA. |
