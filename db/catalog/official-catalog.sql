-- Catálogo oficial de La Rosinelda.
-- Importador idempotente y no destructivo:
--   * No duplica productos ni categorías (ON CONFLICT DO NOTHING).
--   * No sobrescribe precios ni imágenes existentes.
--   * No elimina productos históricos ni toca inventario.
--   * Los productos se publican visibles (active = 1) pero NO comprables
--     (purchasable = 0, price_cents = 0) porque el material de marca no
--     documenta precios. Pendiente de validación con el cliente.

-- 1) Liberar el nombre oficial «Copas» si la categoría de demostración lo ocupa.
UPDATE categories SET name = 'Copas (demostración)'
WHERE id = 'demo-helados' AND name = 'Copas';

-- 2) Categorías oficiales.
INSERT INTO categories(id, name) VALUES
  ('copas', 'Copas'),
  ('especialidades', 'Especialidades'),
  ('frozen-granizados', 'Frozen y Granizados'),
  ('helados', 'Helados'),
  ('crepes-waffles', 'Crepes y Waffles'),
  ('desayunos', 'Desayunos'),
  ('cafe', 'Café')
ON CONFLICT(id) DO NOTHING;

-- 3) Productos oficiales (precio pendiente: price_cents = 0, purchasable = 0).
INSERT INTO products(id, category_id, name, description, price_cents, active, featured, is_demo, purchasable) VALUES
  ('copa-rosinelda', 'copas', 'Copa Rosinelda', 'Copa insignia de la casa, preparada artesanalmente con frutas frescas y helado natural.', 0, 1, 0, 0, 0),
  ('copa-tropical', 'copas', 'Copa Tropical', 'Copa de helado con el toque tropical de frutas frescas.', 0, 1, 0, 0, 0),
  ('copa-amor', 'copas', 'Copa Amor', 'Copa especial de La Rosinelda, ideal para compartir.', 0, 1, 0, 0, 0),
  ('copa-mix', 'copas', 'Copa Mix', 'Copa que combina varios sabores de helado con fruta.', 0, 1, 0, 0, 0),
  ('copa-payaso', 'copas', 'Copa Payaso', 'Copa divertida con helado, fruta y decoración.', 0, 1, 0, 0, 0),
  ('copa-frisky', 'copas', 'Copa Frisky', 'Copa refrescante con helado y frutas frescas.', 0, 1, 0, 0, 0),
  ('banana-split', 'especialidades', 'Banana Split', 'El clásico banana split con banana, helado y crema.', 0, 1, 0, 0, 0),
  ('fresas-con-crema', 'especialidades', 'Fresas con crema', 'Fresas frescas servidas con crema.', 0, 1, 0, 0, 0),
  ('duraznos-con-crema', 'especialidades', 'Duraznos con crema', 'Duraznos frescos servidos con crema.', 0, 1, 0, 0, 0),
  ('ensalada-de-frutas', 'especialidades', 'Ensalada de frutas', 'Ensalada de frutas frescas de temporada.', 0, 1, 0, 0, 0),
  ('frozen-de-sabores', 'frozen-granizados', 'Frozen de sabores', 'Bebida frozen a base de frutas, fría y cremosa.', 0, 1, 0, 0, 0),
  ('granizados-de-sabores', 'frozen-granizados', 'Granizados de sabores', 'Granizado de hielo con sabor a frutas.', 0, 1, 0, 0, 0),
  ('granizado-natural', 'frozen-granizados', 'Granizado natural', 'Granizado natural de fruta fresca.', 0, 1, 0, 0, 0),
  ('helados-de-palo', 'helados', 'Helados de palo', 'Helado de palo de fruta natural.', 0, 1, 0, 0, 0),
  ('sanduches', 'helados', 'Sanduches', 'Sanduche de helado con galleta.', 0, 1, 0, 0, 0),
  ('crepes', 'crepes-waffles', 'Crepes', 'Crepe dulce preparado al momento.', 0, 1, 0, 0, 0),
  ('waffles', 'crepes-waffles', 'Waffles', 'Waffle dulce, dorado y crujiente.', 0, 1, 0, 0, 0),
  ('desayuno', 'desayunos', 'Desayuno', 'Desayuno completo de la casa.', 0, 1, 0, 0, 0),
  ('afogato', 'cafe', 'Afogato', 'Afogato: helado bañado en café caliente.', 0, 1, 0, 0, 0),
  ('late-frio', 'cafe', 'Late frío', 'Café late frío, cremoso y refrescante.', 0, 1, 0, 0, 0),
  ('mocaccino', 'cafe', 'Mocaccino', 'Mocaccino: café con chocolate y leche.', 0, 1, 0, 0, 0)
ON CONFLICT(id) DO NOTHING;

-- 4) Fotografías de portada (WebP optimizadas, 1280×719).
INSERT INTO product_images(product_id, src, alt, width, height) VALUES
  ('copa-rosinelda', '/images/catalog/copa-rosinelda.webp', 'Copa Rosinelda de La Rosinelda', 1280, 719),
  ('copa-tropical', '/images/catalog/copa-tropical.webp', 'Copa Tropical de La Rosinelda', 1280, 719),
  ('copa-amor', '/images/catalog/copa-amor.webp', 'Copa Amor de La Rosinelda', 1280, 719),
  ('copa-mix', '/images/catalog/copa-mix.webp', 'Copa Mix de La Rosinelda', 1280, 719),
  ('copa-payaso', '/images/catalog/copa-payaso.webp', 'Copa Payaso de La Rosinelda', 1280, 719),
  ('copa-frisky', '/images/catalog/copa-frisky.webp', 'Copa Frisky de La Rosinelda', 1280, 719),
  ('banana-split', '/images/catalog/banana-split.webp', 'Banana Split de La Rosinelda', 1280, 719),
  ('fresas-con-crema', '/images/catalog/fresas-con-crema.webp', 'Fresas con crema de La Rosinelda', 1280, 719),
  ('duraznos-con-crema', '/images/catalog/duraznos-con-crema.webp', 'Duraznos con crema de La Rosinelda', 1280, 719),
  ('ensalada-de-frutas', '/images/catalog/ensalada-de-frutas.webp', 'Ensalada de frutas de La Rosinelda', 1280, 719),
  ('frozen-de-sabores', '/images/catalog/frozen-de-sabores.webp', 'Frozen de sabores de La Rosinelda', 1280, 719),
  ('granizados-de-sabores', '/images/catalog/granizados-de-sabores.webp', 'Granizados de sabores de La Rosinelda', 1280, 719),
  ('granizado-natural', '/images/catalog/granizado-natural.webp', 'Granizado natural de La Rosinelda', 1280, 719),
  ('helados-de-palo', '/images/catalog/helados-de-palo.webp', 'Helados de palo de La Rosinelda', 1280, 719),
  ('sanduches', '/images/catalog/sanduches.webp', 'Sanduches de La Rosinelda', 1280, 719),
  ('crepes', '/images/catalog/crepes.webp', 'Crepes de La Rosinelda', 1280, 719),
  ('waffles', '/images/catalog/waffles.webp', 'Waffles de La Rosinelda', 1280, 719),
  ('desayuno', '/images/catalog/desayuno.webp', 'Desayuno de La Rosinelda', 1280, 719),
  ('afogato', '/images/catalog/afogato.webp', 'Afogato de La Rosinelda', 1280, 719),
  ('late-frio', '/images/catalog/late-frio.webp', 'Late frío de La Rosinelda', 1280, 719)
ON CONFLICT(product_id) DO NOTHING;

-- 5) Galería (tomas adicionales).
INSERT INTO product_gallery_images(product_id, position, src, alt, width, height) VALUES
  ('copa-tropical', 2, '/images/catalog/copa-tropical-2.webp', 'Copa Tropical de La Rosinelda (otra vista)', 1280, 719),
  ('banana-split', 2, '/images/catalog/banana-split-2.webp', 'Banana Split de La Rosinelda (otra vista)', 1280, 719),
  ('helados-de-palo', 2, '/images/catalog/helados-de-palo-2.webp', 'Helados de palo de La Rosinelda (otra vista)', 1280, 719),
  ('sanduches', 2, '/images/catalog/sanduches-2.webp', 'Sanduches de La Rosinelda (otra vista)', 1280, 719)
ON CONFLICT(product_id, position) DO NOTHING;
