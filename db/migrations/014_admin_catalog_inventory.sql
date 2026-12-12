CREATE TABLE IF NOT EXISTS admin_product_changes (
  revision INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL REFERENCES products(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS admin_product_changes_product_idx ON admin_product_changes(product_id, revision DESC);

CREATE TABLE IF NOT EXISTS inventory_receipts (
  request_key TEXT PRIMARY KEY NOT NULL,
  movement_id TEXT NOT NULL UNIQUE REFERENCES stock_movements(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id)
) STRICT;

CREATE TABLE IF NOT EXISTS branch_inventory_minimums (
  branch_id TEXT NOT NULL REFERENCES branches(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  minimum INTEGER NOT NULL CHECK (minimum BETWEEN 0 AND 100000000),
  updated_by TEXT NOT NULL REFERENCES staff_users(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (branch_id, ingredient_id)
) STRICT;

CREATE VIEW IF NOT EXISTS branch_inventory_status AS
  SELECT b.*, COALESCE(m.minimum, CASE WHEN b.unit='g' THEN 100 ELSE 5 END) AS threshold
  FROM branch_inventory_balances b
  LEFT JOIN branch_inventory_minimums m ON m.branch_id=b.branch_id AND m.ingredient_id=b.ingredient_id;
