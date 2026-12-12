# Contexto de demostración y contrato de datos

## Configuración de la presentación

Configura `ROSINELDA_DATA_MODE=demo` como variable **privada del servidor** solo en el entorno que usa la base Turso aislada de demostración. Reinicia el servidor local o vuelve a desplegar el entorno de prueba para aplicar la configuración. Mantén la variable sin definir en el entorno comercial. Una URL, cookie, cabecera o preferencia enviada por el navegador no controla la insignia. `DEMO_IDENTITIES` sigue siendo una opción independiente para el manejo de cédulas sintéticas.

La insignia identifica el entorno en la portada, la carta y el panel administrativo. No clasifica registros individuales, no cambia precios ni excluye registros de listados y agregados. El indicador existente de producto de demostración sigue usando el campo autoritativo `products.is_demo`; los productos ficticios creados como parte de un recorrido administrativo pueden carecer de ese indicador, y el agregado de ventas no expone una clasificación equivalente.

## Contrato propuesto para OpenCode

- **Aislamiento por entorno.** Usar bases y credenciales diferentes para demostración y operación comercial. Verificar la correspondencia entre el entorno y la base antes de ejecutar semillas o pruebas que escriban datos.
- **Procedencia por registro.** Si se requiere convivir en una misma base, definir una clasificación persistida y asignada en el servidor para productos y ventas, como `commercial`, `demo` o `unknown` para históricos pendientes de reconciliación. El modo de presentación, el nombre, la descripción y los datos aportados por el navegador no son evidencia de procedencia.
- **Trazabilidad.** La clasificación de la venta queda fijada al crearla. Sus pagos, facturas, anulaciones y movimientos se consultan con la procedencia de la venta original. Los cambios posteriores al catálogo no reclasifican ventas históricas.
- **Consultas coherentes.** Definir la inclusión de cada procedencia en la carta, búsquedas, indicadores, comparaciones y exportaciones. Los agregados comerciales deben aplicar el mismo alcance de organización y sucursal y el mismo criterio de procedencia. Los registros `unknown` requieren revisión y una política explícita antes de etiquetarlos o excluirlos.
- **Respuesta a la interfaz.** Exponer procedencia explícita por producto y venta donde se presenten registros individuales, y el conjunto de procedencias incluido en cada agregado. La interfaz puede entonces etiquetar sin inferencias.
- **Verificación.** Probar que una venta de prueba no incrementa los totales comerciales, que una anulación revierte únicamente su ámbito y que los registros históricos sin clasificar reciben el tratamiento acordado.

Este cambio visual no introduce migraciones, no reasigna registros y no cambia las consultas comerciales.

