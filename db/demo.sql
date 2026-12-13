INSERT INTO categories(id, name) VALUES ('demo-helados', 'Copas (demostración)') ON CONFLICT(id) DO NOTHING;

INSERT INTO products(id, category_id, name, description, price_cents, active, featured, is_demo, purchasable)
VALUES ('demo-copa-rosinelda', 'demo-helados', 'Copa Rosinelda', 'Copa de helado con fruta y una fresa encima.', 450, 1, 1, 1, 1)
ON CONFLICT(id) DO NOTHING;

INSERT INTO product_images(product_id, src, alt, width, height)
VALUES ('demo-copa-rosinelda', '/images/copa-rosinelda.webp', 'Copa Rosinelda con helado y fruta', 960, 1104)
ON CONFLICT(product_id) DO NOTHING;

INSERT INTO ingredients(id, name, unit) VALUES
  ('demo-vaso', 'Copa', 'unidad'),
  ('demo-cono', 'Cono', 'unidad'),
  ('demo-vainilla', 'Helado de vainilla', 'g'),
  ('demo-chocolate', 'Helado de chocolate', 'g'),
  ('demo-helado-fresa', 'Helado de fresa', 'g'),
  ('demo-chispas', 'Chispas', 'g'),
  ('demo-salsa', 'Salsa de fresa', 'g')
ON CONFLICT(id) DO NOTHING;

INSERT INTO recipes(id, name) VALUES
  ('demo-rec-copa', 'Servir en copa'),
  ('demo-rec-cono', 'Servir en cono'),
  ('demo-rec-vainilla', 'Porción de vainilla'),
  ('demo-rec-chocolate', 'Porción de chocolate'),
  ('demo-rec-fresa', 'Porción de fresa'),
  ('demo-rec-chispas', 'Porción de chispas'),
  ('demo-rec-salsa', 'Porción de salsa de fresa')
ON CONFLICT(id) DO NOTHING;

INSERT INTO recipe_items(recipe_id, ingredient_id, quantity) VALUES
  ('demo-rec-copa', 'demo-vaso', 1),
  ('demo-rec-cono', 'demo-cono', 1),
  ('demo-rec-vainilla', 'demo-vainilla', 80),
  ('demo-rec-chocolate', 'demo-chocolate', 80),
  ('demo-rec-fresa', 'demo-helado-fresa', 80),
  ('demo-rec-chispas', 'demo-chispas', 8),
  ('demo-rec-salsa', 'demo-salsa', 12)
ON CONFLICT(recipe_id, ingredient_id) DO NOTHING;

INSERT INTO builder_options(id, kind, name, price_cents, recipe_id, active, sort_order, is_demo) VALUES
  ('demo-copa', 'presentation', 'Copa', 125, 'demo-rec-copa', 1, 1, 1),
  ('demo-cono', 'presentation', 'Cono', 100, 'demo-rec-cono', 1, 2, 1),
  ('demo-vainilla', 'flavor', 'Vainilla', 150, 'demo-rec-vainilla', 1, 1, 1),
  ('demo-chocolate', 'flavor', 'Chocolate', 175, 'demo-rec-chocolate', 1, 2, 1),
  ('demo-fresa', 'flavor', 'Fresa', 160, 'demo-rec-fresa', 1, 3, 1),
  ('demo-chispas', 'topping', 'Chispas', 50, 'demo-rec-chispas', 1, 1, 1),
  ('demo-salsa', 'topping', 'Salsa de fresa', 75, 'demo-rec-salsa', 1, 2, 1)
ON CONFLICT(id) DO NOTHING;

INSERT INTO recipes(id, name, product_id)
VALUES ('demo-rec-producto', 'Copa Rosinelda de demostración', 'demo-copa-rosinelda')
ON CONFLICT(id) DO NOTHING;

INSERT INTO recipe_items(recipe_id, ingredient_id, quantity) VALUES
  ('demo-rec-producto', 'demo-vaso', 1),
  ('demo-rec-producto', 'demo-vainilla', 80),
  ('demo-rec-producto', 'demo-salsa', 12)
ON CONFLICT(recipe_id, ingredient_id) DO NOTHING;

INSERT INTO product_price_history(product_id, valid_from, price_cents)
SELECT id, '2026-01-01T00:00:00Z', price_cents FROM products
WHERE id = 'demo-copa-rosinelda' AND is_demo = 1
ON CONFLICT(product_id, valid_from) DO NOTHING;

INSERT INTO organizations(id, name) VALUES ('demo-rosinelda', 'La Rosinelda · Demostración')
ON CONFLICT(id) DO NOTHING;

INSERT INTO branches(id, organization_id, code, name) VALUES
  ('demo-local-1', 'demo-rosinelda', 'L01', 'Local 1'),
  ('demo-local-2', 'demo-rosinelda', 'L02', 'Local 2')
ON CONFLICT(id) DO NOTHING;

INSERT INTO staff_users(id, auth_subject, role) VALUES
  ('demo-pos-admin', 'demo:pos:admin', 'admin'),
  ('demo-pos-cashier', 'demo:pos:cashier', 'cashier')
ON CONFLICT(id) DO NOTHING;

INSERT INTO staff_users(id, auth_subject, role, job_role) VALUES
  ('demo-pos-kitchen', 'demo:pos:kitchen', 'cashier', 'kitchen')
ON CONFLICT(id) DO NOTHING;

INSERT INTO staff_organizations(staff_id, organization_id, display_name) VALUES
  ('demo-pos-admin', 'demo-rosinelda', 'Administración de demostración'),
  ('demo-pos-cashier', 'demo-rosinelda', 'Cajero de demostración'),
  ('demo-pos-kitchen', 'demo-rosinelda', 'Cocina de demostración')
ON CONFLICT(staff_id) DO NOTHING;

INSERT INTO staff_branch_assignments(staff_id, branch_id, organization_id, updated_by)
VALUES ('demo-pos-cashier', 'demo-local-1', 'demo-rosinelda', 'demo-pos-admin')
ON CONFLICT(staff_id, branch_id) DO NOTHING;

INSERT INTO staff_branch_assignments(staff_id, branch_id, organization_id, updated_by)
VALUES
  ('demo-pos-kitchen', 'demo-local-1', 'demo-rosinelda', 'demo-pos-admin'),
  ('demo-pos-kitchen', 'demo-local-2', 'demo-rosinelda', 'demo-pos-admin')
ON CONFLICT(staff_id, branch_id) DO NOTHING;

INSERT INTO invoice_series(code) VALUES ('DEMO') ON CONFLICT(code) DO NOTHING;

INSERT INTO tax_rates(id, name, rate_bps, effective_from)
SELECT 'demo-pos-iva', 'IVA de demostración', 1500, '2026-01-01T00:00:00Z'
WHERE NOT EXISTS (SELECT 1 FROM tax_rates)
ON CONFLICT(id) DO NOTHING;

INSERT INTO stock_movements(id, ingredient_id, quantity_delta, reason, branch_id)
SELECT 'demo-opening-' || id, id, CASE WHEN unit = 'g' THEN 2500 ELSE 50 END, 'demo_opening', 'demo-local-1'
FROM ingredients
WHERE id IN ('demo-vaso', 'demo-cono', 'demo-vainilla', 'demo-chocolate', 'demo-helado-fresa', 'demo-chispas', 'demo-salsa')
ON CONFLICT(id) DO NOTHING;

INSERT INTO stock_movements(id, ingredient_id, quantity_delta, reason, branch_id)
SELECT 'demo-l2-opening-' || id, id, CASE WHEN unit = 'g' THEN 2500 ELSE 50 END, 'demo_opening_l2', 'demo-local-2'
FROM ingredients
WHERE id IN ('demo-vaso', 'demo-cono', 'demo-vainilla', 'demo-chocolate', 'demo-helado-fresa', 'demo-chispas', 'demo-salsa')
ON CONFLICT(id) DO NOTHING;

INSERT INTO customers(id, account_code) VALUES ('demo-pos-cliente', 'DEMO-CLIENTE')
ON CONFLICT(id) DO NOTHING;

INSERT INTO customer_accounts(customer_id, email, display_name, password_hash)
VALUES ('demo-pos-cliente', 'cliente@demo.rosinelda', 'Cliente de demostración',
  'scrypt$16384$8$1$2daf49642029f16f049d2f4c2ceb9f53$8773ca610d95460c950a8acd7903630e30ad694ff514d0f3eb829d2e453f8a6f68062908de4bdf7d011f8debe667627da9587327cadbc60f1c25d2c7e95839c3')
ON CONFLICT DO NOTHING;

INSERT INTO loyalty_rewards(id, name, points_required, product_id)
VALUES ('demo-recompensa-helado', 'Helado gratis del Club Rosinelda', 10, 'demo-copa-rosinelda')
ON CONFLICT(id) DO NOTHING;
