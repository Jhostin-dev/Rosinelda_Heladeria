# Rosinelda Smart

Página pública de La Rosinelda, heladería de Ibarra, Ecuador. Primera entrega para la VibeThon 2026.

## Ejecutar en local

Con Node.js 22 o superior y npm, ejecuta estos comandos desde la raíz del repositorio.

```sh
npm ci
npm run dev
```

Abre [la página en tu navegador](http://localhost:3000).

## Comprobar la entrega

```sh
npm run lint
npm run build
npm run typecheck
```

`npm run start` sirve el resultado de la compilación. La página pública se prerenderiza y usa fotografías locales en WebP.

## Estructura

- `app/` contiene la ruta pública, los metadatos y las variables de marca.
- `components/` contiene la navegación, los avisos, el catálogo y el pie de página.
- `lib/catalog.ts` define el contrato de productos destacados y el punto de consulta en el servidor.
- `public/images/` contiene los recursos de marca y la foto de portada.

Para incorporar el Vibe Pack oficial, actualiza las variables de `app/globals.css` y el archivo `public/images/rosinelda.webp`.

## Integración con Turso y Vercel Blob

Conecta `getFeaturedProducts()` a una consulta del backend propio que devuelva los productos publicados con su nombre, descripción, precio en centavos y dimensiones de imagen. Conserva las credenciales en variables de entorno del servidor. Configura el host de Vercel Blob en `images.remotePatterns` de Next.js cuando estén disponibles las imágenes administradas.

El catálogo presenta un estado vacío hasta disponer de datos reales. Las funciones de cuenta, pedidos, constructor, inscripción al club e instalación PWA quedan para etapas posteriores.

## Capturas

[Escritorio](docs/capturas/escritorio.webp) · [Móvil](docs/capturas/movil.webp)
