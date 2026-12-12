# Segunda pasada visual de Rosinelda Smart V2

Base de revisión: integración del PR #29 en `main` (`509e0ae`).

| Prioridad | Hallazgo | Ajuste |
| --- | --- | --- |
| Alta | En caja a 768 px, el campo Cliente cortaba «Consumidor final». El ancho de la columna también limitaba los controles de cantidad. | Cliente ocupa su fila. La cuadrícula reparte el espacio en tableta. Los controles visibles de cantidad tienen un objetivo de 44 px. |
| Alta | El selector global de campos de caja también dimensionaba la casilla para confirmar la membresía. | La casilla se alinea con su etiqueta y se puede activar desde toda la fila. La consulta y confirmación usan las mismas reglas. |
| Media | A 390 px, el menú administrativo desplazaba opciones fuera de la vista y período y sucursal tenían el mismo tratamiento. | El menú se distribuye en varias filas. La sección Sucursal lleva un rótulo y un estado activo distinguible. Rango personalizado muestra un indicador de expansión. |
| Media | El fundido de la bola iniciaba al 58 % de opacidad y debilitaba brevemente el contacto con la base. | El sabor cambia con un fundido breve desde el 88 %. Los toppings tienen su propia entrada. Con movimiento reducido ambos cambios son inmediatos. |

La paleta conserva los siete valores de la guía oficial, Open Sans y el SVG de La Rosinelda. Las fotografías y las capas del constructor conservan sus recursos, escala y anclajes. Los gráficos siguen comparando importes y conteos reales, con las cifras visibles.

La inspección cubrió las rutas de navegación con sesiones de invitado, cliente, cajero y administrador en cuatro anchuras. Se revisaron también la carga de caja y constructor, un seguimiento inexistente y el error de consulta de membresía. La prueba visual del constructor usa las capas reales y comprueba copa, cono, sabores, toppings y modo clásico.

## Pendientes para backend

- La integración del PR #30 aporta el identificador y nombre de categoría por producto. Caja permite buscar por ambos nombres y filtrar por categoría.
- `/sucursales` carga la interfaz con estado HTTP 200, pero la consulta de gestión devuelve 401 para visitantes. Sigue pendiente definir si esta ruta operativa debe redirigir a iniciar sesión o si requiere un directorio público separado. La portada ya ofrece la ubicación pública.
- La matriz usa cuentas y datos de Turso de demostración. Una distribución distinta de nombres, importes o ventas puede producir casos de densidad adicionales.

## Referencias de revisión

[Emil Kowalski](https://github.com/emilkowalski/skills), [Impeccable](https://github.com/pbakaus/impeccable) y [Taste Skill](https://github.com/Leonxlnx/taste-skill). Se aplicaron movimiento breve, foco visible y revisión directa en navegador.

