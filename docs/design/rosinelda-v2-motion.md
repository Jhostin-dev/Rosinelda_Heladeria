# Movimiento

Las interacciones de Rosinelda V2 se apoyan en duración breve y una curva de salida común. Se utilizan dos duraciones en el sistema, 140 ms para interacción y 240 ms para presentación. La portada tiene una entrada única de 420 ms.

| Contexto | Señal |
| --- | --- |
| Landing | La foto y el titular entran una vez en el primer encuadre con un pequeño desplazamiento y opacidad. |
| Catálogo | Color de selección y enfoque visibles, movimiento leve en controles y foto solo cuando hay puntero. |
| Constructor | El cambio de sabor y cobertura se lee como una transición breve de opacidad dentro del mismo encuadre. El soporte y la geometría se mantienen durante el cambio. |
| Caja | Añadir un producto actualiza su cantidad y el carrito inmediatamente. El feedback visual acompaña el estado de operación. |
| Dashboard | Las barras se revelan al abrir la vista. Las cifras aparecen directamente con su valor real. Los filtros conservan la navegación y validación de servidor. |

`prefers-reduced-motion` desactiva el revelado y los desplazamientos de esta capa. Los efectos son decorativos y el texto, importes, foco y estados siguen disponibles. Evitamos temporizadores que demoren el pago y animaciones de altura que desplacen los controles.
