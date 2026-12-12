# Sistema de diseño Rosinelda V2

La paleta procede de la identidad oficial incorporada en el proyecto: marrón `#61340E`, marrón claro `#875C38`, beige `#D9C090`, rojo `#BB1F34`, amarillo `#FBD356`, celeste `#7DCBE3` y blanco `#FFFFFF`. Los fondos secundarios usan mezclas de estos colores. La Guía visual local confirma los siete HEX y Open Sans como respaldo de Myriad Pro. Se mantiene Open Sans en titulares, navegación, datos y formularios. El peso, espaciado y cursiva establecen la jerarquía editorial.

- **Espaciado.** Unidades operativas de 4, 8, 12, 16, 24 y 32 px. Las páginas comerciales usan márgenes fluidos con `clamp()`.
- **Controles.** Foco visible rojo, área táctil de 44 px, etiqueta asociada y estado activo también indicado en texto, subrayado o `aria-current`.
- **Tablas.** Cabeceras explícitas, números tabulares, filas divisorias y texto que se adapta en columnas estrechas. Las tablas de edición conservan sus regiones desplazables.
- **Datos.** El panel consume el contrato administrativo existente. Las comparaciones se representan con barras horizontales y sus importes en texto. El servicio no entrega una serie temporal para la portada administrativa. Un gráfico histórico sería un contrato adicional con el backend.
- **Caja.** La búsqueda por nombre filtra el catálogo ya autorizado. La selección por categorías necesita `categoryId` y `categoryName` opcionales por producto en `PosView.products`. El campo lo incorporará el backend. Los productos sin categoría seguirán accesibles desde «Todos».
- **Imágenes.** La foto de portada y las fotos del catálogo reutilizan WebP oficiales ya incorporados. Los componentes de constructor utilizan sus activos existentes, descritos en su documentación.
