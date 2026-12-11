ALTER TABLE stock_movements ADD COLUMN branch_id TEXT REFERENCES branches(id);

CREATE INDEX IF NOT EXISTS stock_movements_branch_idx
  ON stock_movements(branch_id, ingredient_id);

-- Los movimientos heredados pertenecen al único local que operaba la caja.
UPDATE stock_movements
SET branch_id = (SELECT id FROM branches WHERE code = 'L01' AND active = 1 LIMIT 1)
WHERE branch_id IS NULL
  AND EXISTS (SELECT 1 FROM branches WHERE code = 'L01' AND active = 1);

CREATE VIEW IF NOT EXISTS branch_inventory_balances AS
  SELECT b.id AS branch_id, i.id AS ingredient_id, i.unit,
    COALESCE(SUM(m.quantity_delta), 0) AS available_quantity
  FROM branches b
  CROSS JOIN ingredients i
  LEFT JOIN stock_movements m ON m.branch_id = b.id AND m.ingredient_id = i.id
  GROUP BY b.id, i.id, i.unit;

CREATE TABLE IF NOT EXISTS loyalty_redemption_requests (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL UNIQUE,
  request_key TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  reward_id TEXT NOT NULL,
  reward_cost INTEGER NOT NULL CHECK (reward_cost > 0),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at TEXT,
  confirmed_by TEXT REFERENCES staff_users(id),
  cancelled_at TEXT,
  cancellation_reason TEXT,
  FOREIGN KEY (reward_id, reward_cost) REFERENCES loyalty_rewards(id, points_required),
  UNIQUE (id, customer_id),
  CHECK (
    (status = 'pending' AND confirmed_at IS NULL AND confirmed_by IS NULL AND cancelled_at IS NULL)
    OR (status = 'confirmed' AND confirmed_at IS NOT NULL AND confirmed_by IS NOT NULL AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND confirmed_at IS NULL AND confirmed_by IS NULL)
  )
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS loyalty_redemption_pending_idx
  ON loyalty_redemption_requests(customer_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS loyalty_redemption_customer_idx
  ON loyalty_redemption_requests(customer_id, created_at);
CREATE INDEX IF NOT EXISTS loyalty_redemption_branch_idx
  ON loyalty_redemption_requests(branch_id, status, created_at);

CREATE TABLE IF NOT EXISTS loyalty_redemptions (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES loyalty_redemption_requests(id),
  confirmation_key TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL,
  reward_id TEXT NOT NULL,
  reward_cost INTEGER NOT NULL CHECK (reward_cost > 0),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (request_id, customer_id) REFERENCES loyalty_redemption_requests(id, customer_id),
  FOREIGN KEY (reward_id, reward_cost) REFERENCES loyalty_rewards(id, points_required),
  UNIQUE (id, customer_id)
) STRICT;

CREATE INDEX IF NOT EXISTS loyalty_redemptions_customer_idx
  ON loyalty_redemptions(customer_id, created_at);
CREATE INDEX IF NOT EXISTS loyalty_redemptions_branch_idx
  ON loyalty_redemptions(branch_id, created_at);

CREATE TABLE IF NOT EXISTS loyalty_redemption_movements (
  redemption_id TEXT NOT NULL REFERENCES loyalty_redemptions(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  movement_id TEXT NOT NULL UNIQUE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  FOREIGN KEY (movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id),
  PRIMARY KEY (redemption_id, ingredient_id)
) STRICT;

CREATE TABLE IF NOT EXISTS loyalty_redemption_audit (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES loyalty_redemption_requests(id),
  redemption_id TEXT REFERENCES loyalty_redemptions(id),
  staff_id TEXT REFERENCES staff_users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('requested', 'cancelled', 'confirmed', 'rejected')),
  request_key TEXT NOT NULL UNIQUE,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS loyalty_redemption_audit_request_idx
  ON loyalty_redemption_audit(request_id, created_at);

CREATE VIEW IF NOT EXISTS loyalty_available_balances AS
  SELECT c.id AS customer_id,
    COALESCE((SELECT SUM(e.points_delta) FROM loyalty_entries e WHERE e.customer_id = c.id), 0)
      - COALESCE((SELECT SUM(r.reward_cost) FROM loyalty_redemptions r WHERE r.customer_id = c.id), 0) AS points
  FROM customers c;
