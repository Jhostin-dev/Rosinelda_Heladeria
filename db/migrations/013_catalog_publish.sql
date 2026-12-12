-- Publicación del catálogo oficial.
-- Añade el control de "comprable" para publicar productos visibles
-- cuyo precio todavía no está confirmado (precio pendiente de validación).
ALTER TABLE products ADD COLUMN purchasable INTEGER NOT NULL DEFAULT 0;

-- Los productos con un precio ya confirmado (price_cents > 0) se marcan comprables.
UPDATE products SET purchasable = 1 WHERE price_cents > 0;
