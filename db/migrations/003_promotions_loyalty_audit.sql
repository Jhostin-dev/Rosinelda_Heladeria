CREATE TABLE IF NOT EXISTS promotions (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('fixed', 'percent')),
  fixed_cents INTEGER,
  discount_bps INTEGER,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL CHECK (ends_at > starts_at),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  CHECK (
    (kind = 'fixed' AND fixed_cents IS NOT NULL AND fixed_cents > 0 AND discount_bps IS NULL)
    OR (kind = 'percent' AND discount_bps IS NOT NULL AND discount_bps BETWEEN 1 AND 10000 AND fixed_cents IS NULL)
  )
) STRICT;

CREATE TABLE IF NOT EXISTS promotion_products (
  promotion_id TEXT NOT NULL REFERENCES promotions(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  PRIMARY KEY (promotion_id, product_id)
) STRICT;

CREATE TABLE IF NOT EXISTS order_promotions (
  order_id TEXT NOT NULL REFERENCES orders(id),
  promotion_id TEXT NOT NULL REFERENCES promotions(id),
  discount_cents INTEGER NOT NULL CHECK (discount_cents > 0),
  PRIMARY KEY (order_id, promotion_id)
) STRICT;

CREATE TABLE IF NOT EXISTS loyalty_rewards (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  points_required INTEGER NOT NULL CHECK (points_required > 0),
  product_id TEXT NOT NULL REFERENCES products(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (id, points_required)
) STRICT;

CREATE TABLE IF NOT EXISTS loyalty_entries (
  id TEXT PRIMARY KEY NOT NULL,
  request_key TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('earn', 'redeem', 'reverse')),
  points_delta INTEGER NOT NULL CHECK (points_delta BETWEEN -1000000 AND 1000000 AND points_delta <> 0),
  reward_id TEXT,
  reward_cost INTEGER,
  reversal_of TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id, customer_id) REFERENCES orders(id, customer_id),
  FOREIGN KEY (reward_id, reward_cost) REFERENCES loyalty_rewards(id, points_required),
  FOREIGN KEY (reversal_of, order_id, customer_id) REFERENCES loyalty_entries(id, order_id, customer_id),
  UNIQUE (id, order_id, customer_id),
  CHECK (
    (kind = 'earn' AND points_delta > 0 AND reward_id IS NULL AND reward_cost IS NULL AND reversal_of IS NULL)
    OR (kind = 'redeem' AND reward_id IS NOT NULL AND reward_cost IS NOT NULL AND points_delta = -reward_cost AND reversal_of IS NULL)
    OR (kind = 'reverse' AND reward_id IS NULL AND reward_cost IS NULL AND reversal_of IS NOT NULL AND reversal_of <> id)
  )
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS loyalty_earn_once_idx ON loyalty_entries(order_id) WHERE kind = 'earn';
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_redeem_once_idx ON loyalty_entries(order_id) WHERE kind = 'redeem';
CREATE INDEX IF NOT EXISTS loyalty_customer_idx ON loyalty_entries(customer_id, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS stock_movement_source_idx ON stock_movements(id, ingredient_id);

CREATE TABLE IF NOT EXISTS order_stock_movements (
  order_id TEXT NOT NULL REFERENCES orders(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  movement_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('sale', 'void')),
  FOREIGN KEY (movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id),
  PRIMARY KEY (order_id, ingredient_id, kind)
) STRICT;

CREATE TABLE IF NOT EXISTS order_audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('created', 'payment_declined', 'paid', 'invoiced', 'voided')),
  request_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS order_audit_history_idx ON order_audit_events(order_id, created_at);

CREATE VIEW IF NOT EXISTS inventory_balances AS
  SELECT i.id AS ingredient_id, i.unit, COALESCE(SUM(m.quantity_delta), 0) AS available_quantity
  FROM ingredients i LEFT JOIN stock_movements m ON m.ingredient_id = i.id
  GROUP BY i.id, i.unit;

CREATE VIEW IF NOT EXISTS loyalty_balances AS
  SELECT c.id AS customer_id, COALESCE(SUM(e.points_delta), 0) AS points
  FROM customers c LEFT JOIN loyalty_entries e ON e.customer_id = c.id
  GROUP BY c.id;
