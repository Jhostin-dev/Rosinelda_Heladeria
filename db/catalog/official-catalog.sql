-- Catálogo oficial de La Rosinelda (corregido).
-- Importador idempotente y no destructivo:
--   * Corrige categorías, nombres y descripciones sin tocar precios (UPSERT).
--   * No duplica productos ni categorías.
--   * No elimina productos históricos ni inventario.
--   * El producto de demostración se excluye del catálogo público en la consulta (is_demo = 0).

-- 1) Liberar el nombre «Copas» si la categoría de demostración lo ocupa.
UPDATE categories SET name = 'Copas (demostración)' WHERE id = 'demo-helados' AND name = 'Copas';

-- 2) Categorías oficiales (crear si faltan y normalizar el nombre).
INSERT INTO categories(id, name) VALUES
  ('copas', 'Copas'),
  ('especialidades', 'Especialidades'),
  ('frozen-granizados', 'Frozen y Granizados'),
  ('helados', 'Helados'),
  ('sanduches', 'Sanduches'),
  ('waffles-crepes', 'Waffles y Crepes'),
  ('desayunos', 'Desayunos'),
  ('cafe-bebidas', 'Café y Bebidas')
ON CONFLICT(id) DO UPDATE SET name = excluded.name;

-- 3) Productos oficiales (precio pendiente: price_cents = 0, purchasable = 0).
--    Se corrigen categoría/nombre/descripción sin sobrescribir el precio.
INSERT INTO products(id, category_id, name, description, price_cents, active, featured, is_demo, purchasable) VALUES
  ('copa-rosinelda', 'copas', 'Copa Rosinelda', 'Copa insignia de la casa, preparada artesanalmente.', 0, 1, 1, 0, 0),
  ('copa-tropical', 'copas', 'Copa Tropical', 'Copa de helado con un toque tropical.', 0, 1, 0, 0, 0),
  ('copa-amor', 'copas', 'Copa Amor', 'Copa especial de La Rosinelda, ideal para compartir.', 0, 1, 0, 0, 0),
  ('copa-mix', 'copas', 'Copa Mix', 'Copa que combina varios sabores de helado.', 0, 1, 0, 0, 0),
  ('copa-payaso', 'copas', 'Copa Payaso', 'Copa divertida para los más pequeños.', 0, 1, 0, 0, 0),
  ('copa-frisky', 'copas', 'Copa Frisky', 'Copa refrescante de la casa.', 0, 1, 0, 0, 0),
  ('banana-split', 'especialidades', 'Banana Split', 'El clásico banana split con helado y fruta.', 0, 1, 1, 0, 0),
  ('fresas-con-crema', 'especialidades', 'Fresas con crema', 'Fresas frescas servidas con crema.', 0, 1, 1, 0, 0),
  ('duraznos-con-crema', 'especialidades', 'Duraznos con crema', 'Duraznos frescos servidos con crema.', 0, 1, 0, 0, 0),
  ('ensalada-de-frutas', 'especialidades', 'Ensalada de frutas', 'Ensalada de frutas frescas de temporada.', 0, 1, 0, 0, 0),
  ('frozen-de-sabores', 'frozen-granizados', 'Frozen de sabores', 'Bebida frozen a base de frutas, fría y cremosa.', 0, 1, 0, 0, 0),
  ('granizados-de-sabores', 'frozen-granizados', 'Granizados de sabores', 'Granizado de hielo con sabor a frutas.', 0, 1, 0, 0, 0),
  ('granizado-natural', 'frozen-granizados', 'Granizado natural', 'Granizado natural de fruta fresca.', 0, 1, 0, 0, 0),
  ('helados-de-palo', 'helados', 'Helados de palo', 'Helado de palo artesanal de la casa.', 0, 1, 0, 0, 0),
  ('sanduches', 'sanduches', 'Sanduches', 'Sanduche de la casa, preparado al momento.', 0, 1, 0, 0, 0),
  ('crepes', 'waffles-crepes', 'Crepes', 'Crepe dulce preparado al momento.', 0, 1, 0, 0, 0),
  ('waffles', 'waffles-crepes', 'Waffles', 'Waffle dulce, dorado y crujiente.', 0, 1, 0, 0, 0),
  ('desayuno', 'desayunos', 'Desayuno', 'Desayuno completo de la casa.', 0, 1, 0, 0, 0),
  ('afogato', 'cafe-bebidas', 'Afogato', 'Afogato: helado bañado en café.', 0, 1, 0, 0, 0),
  ('late-frio', 'cafe-bebidas', 'Late frío', 'Café late frío, cremoso y refrescante.', 0, 1, 0, 0, 0),
  ('mocaccino', 'cafe-bebidas', 'Mocaccino', 'Mocaccino: café con chocolate y leche.', 0, 1, 0, 0, 0)
ON CONFLICT(id) DO UPDATE SET
  category_id = excluded.category_id,
  name = excluded.name,
  description = excluded.description,
  featured = excluded.featured;

-- 4) Desactivar categorías legadas que quedaron vacías (no se borran).
UPDATE categories SET active = 0 WHERE id IN ('crepes-waffles', 'cafe');

-- 5) Fotografías de portada (WebP optimizadas, 1280×719).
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
  ('late-frio', '/images/catalog/late-frio.webp', 'Late frío de La Rosinelda', 1280, 719),
  ('mocaccino', '/images/catalog/mocaccino.webp', 'Mocaccino de La Rosinelda', 1280, 719)
ON CONFLICT(product_id) DO UPDATE SET src = excluded.src, alt = excluded.alt, width = excluded.width, height = excluded.height;

-- 6) Galería (tomas adicionales).
INSERT INTO product_gallery_images(product_id, position, src, alt, width, height) VALUES
  ('copa-tropical', 2, '/images/catalog/copa-tropical-2.webp', 'Copa Tropical de La Rosinelda (otra vista)', 1280, 719),
  ('banana-split', 2, '/images/catalog/banana-split-2.webp', 'Banana Split de La Rosinelda (otra vista)', 1280, 719),
  ('helados-de-palo', 2, '/images/catalog/helados-de-palo-2.webp', 'Helados de palo de La Rosinelda (otra vista)', 1280, 719),
  ('sanduches', 2, '/images/catalog/sanduches-2.webp', 'Sanduches de La Rosinelda (otra vista)', 1280, 719)
ON CONFLICT(product_id, position) DO UPDATE SET src = excluded.src, alt = excluded.alt, width = excluded.width, height = excluded.height;
