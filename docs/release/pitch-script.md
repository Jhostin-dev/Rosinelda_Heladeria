# Guion de pitch — Rosinelda Smart

Duración objetivo: 3 minutos (ajustar a 2–4 según las reglas oficiales).  
Grabar preferentemente en la Preview demo aislada, nunca mostrando credenciales privadas ni datos personales.

## 0:00–0:20 — Apertura

“La Rosinelda es una heladería de Ibarra que necesitaba ordenar su operación: catálogo, caja, inventario, fidelización y reportes. Rosinelda Smart reúne todo en una plataforma web con datos en Turso y despliegue en Vercel.”

Mostrar la portada.

## 0:20–0:50 — Experiencia cliente

- Abrir catálogo y filtrar una categoría.
- Abrir un producto y mostrar el constructor fotográfico.
- Elegir Copa, Vainilla y Chispas; mostrar el precio y agregar al carrito.
- Abrir el Club Rosinelda y explicar sellos, recompensas y pedidos.

“El cliente compra, consulta su historial y acumula sellos sin instalar una aplicación.”

## 0:50–1:20 — Login y roles

- Abrir “Iniciar sesión”.
- Mostrar el formulario único: correo o usuario y contraseña.
- Iniciar como administrador demo; explicar que el servidor determina el rol y que el botón o la URL no conceden permisos.
- Mostrar brevemente “Explora Rosinelda Smart” y aclarar que las demos solo funcionan en el entorno aislado.

## 1:20–2:00 — Administración y catálogo

- Dashboard: ventas, período, sucursal, métodos de pago, pedidos, inventario y alertas.
- Productos: crear/editar un producto ficticio, precio de prueba, receta y foto.
- Inventario: entrada de stock, mínimo, merma o transferencia.
- Aclarar: “Los precios de la carta real se cargan cuando el propietario los confirme; el catálogo oficial permanece no comprable”.

## 2:00–2:35 — Caja, factura y cocina

- Entrar como cajero.
- Buscar producto, elegir cantidad, cliente ficticio y pago simulado en efectivo.
- Confirmar venta y abrir la factura interna.
- Mostrar cocina: pendiente → preparación → listo → entregado.
- Mostrar el descuento de inventario y la anulación con reposición.

## 2:35–2:55 — Arquitectura y confiabilidad

“Next.js y TypeScript en Vercel; Turso/libSQL como base transaccional; sesiones HttpOnly revocables; contraseñas con scrypt; permisos por rol y sucursal; migraciones 001–020; pruebas Playwright para caja, clientes, canjes, inventario, finanzas, seguridad y responsive.”

Mostrar brevemente `docs/database.md` o el README.

## 2:55–3:10 — Cierre

“Rosinelda Smart permite vender, controlar stock, entender el negocio y fidelizar clientes desde una sola plataforma. La demo está aislada de la base comercial y la operación real se activa cuando el propietario aprueba precios, cuentas y migraciones.”

## Checklist antes de grabar

- Usar Preview demo aislada con marca `demo-isolated`.
- Confirmar que los tres botones demo abren cliente, caja y administración.
- Tener productos y stock ficticios suficientes.
- No mostrar contraseñas, cookies, tokens ni datos personales.
- No afirmar que Blob está activo si no se verificó.
- No afirmar precios oficiales.
- Grabar en una URL autorizada y comprobar el audio/duración.
