# Auditoría visual de Rosinelda V2

Base: `df88944`, main integrado por #27. Pruebas en navegador sobre Turso de demostración a 390, 768, 1024 y 1440 px. Comparativas y resultados de rutas se guardan con el prefijo `rosinelda-v2-capturas`.

| Superficie | Hallazgo | Acción priorizada |
| --- | --- | --- |
| Administración | La página apila filtros y da el mismo peso a cifras, alertas, actividad y enlaces. En móvil lleva demasiado desplazamiento para detectar urgencias. | Priorizar ventas y alertas, separar navegación, usar barras comparativas con importes visibles y una tabla legible. |
| Caja y navegación del personal | El título y las tarjetas consumen espacio operativo. Encontrar un producto exige recorrer la lista. | Añadir búsqueda local, compactar el catálogo y distinguir el cobro. El contrato POS solo proporciona ID, nombre y precio por producto. Las categorías esperan el campo real del backend. |
| Landing y ubicación | La portada se apoya en formas decorativas y el contacto queda al final. Los mensajes de proceso compiten con los nombres de productos. | Fotografía protagonista, jerarquía editorial y un bloque «Visítanos» con los enlaces suministrados. |
| Catálogo y detalle | La selección de categoría necesita persistencia visual al navegar por teclado. Las fotos del catálogo ya están optimizadas y los precios pendientes se distinguen. | Mejorar selección y microinteracciones. Conservar medios y estados de compra. |
| Constructor | Modo fotográfico integrado en main. La posición de recipiente, bola y toppings es sensible a cambios de geometría. | Animar opacidad local y mantener el encuadre y los controles existentes. |
| Carrito, checkout y seguimiento | La utilidad depende del orden de resumen, estados y acciones. El estado vacío no permite observar una dirección particular ni una orden real. | Conservar las operaciones y revisar jerarquía y límites de contenedores. |
| Registro, acceso, cuenta, historial y recompensas | Los controles mantienen una tipografía común. Conviene dar consistencia a formularios, foco y alineación. | Aplicar ajustes locales de campo, foco y panel sin alterar sesión o identificación. |
| Ventas, pedidos, facturas, canjes y turnos | Los flujos existentes dependen de navegación y estados claros. La factura tiene reglas de impresión propias. | Preservar los recorridos y evitar animación en documentos de impresión. |
| Productos, inventario, finanzas y sucursales | Las pantallas existentes ya separan la edición, los listados y las consultas. Las tablas dependen de su región desplazable. | Respetar su estructura y centralizar los accesos en el dashboard. |

## Referencias revisadas

- Impeccable describe auditoría y crítica por prioridad. Se aplicó esa jerarquía al panel antes de tocar las pantallas de operación. [Repositorio](https://github.com/pbakaus/impeccable)
- Emil Kowalski propone movimiento breve, sensible al contexto y con salida suave, además de retirar efectos que demoran acciones frecuentes. [Repositorio](https://github.com/emilkowalski/skills)
- Taste Skill enfatiza recursos reales, una dirección de arte común y comprobaciones efectivas en navegador. [Repositorio](https://github.com/Leonxlnx/taste-skill)
- Rosinelda OS sirve de referencia secundaria para separar los recorridos públicos y operativos. Se consultó la organización pública del proyecto. [Repositorio](https://github.com/esteban-dcp/rosinelda-os)

Las tres referencias de diseño se consultaron en su documentación pública. Se verificó que no estaban instaladas como habilidades locales y no se ejecutaron sus instaladores. La competencia se revisó como referencia de organización.

## Evidencia de referencia

La ronda inicial generó 96 capturas en 24 escenarios. Recompensas excedía el ancho de 390 px en 96 px por el ancho intrínseco del select. La consulta de un identificador de pedido inexistente mostró el 404 esperado. La guía visual local de dos páginas confirmó los siete colores de main y el uso de Open Sans como respaldo.
