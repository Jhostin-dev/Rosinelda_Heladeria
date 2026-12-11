CREATE TABLE IF NOT EXISTS public_order_loyalty_entries (
  id TEXT PRIMARY KEY NOT NULL,
  request_key TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES public_orders(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  kind TEXT NOT NULL CHECK (kind IN ('earn', 'reverse')),
  points_delta INTEGER NOT NULL CHECK (
    (kind = 'earn' AND points_delta = 1)
    OR (kind = 'reverse' AND points_delta = -1)
  ),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS public_order_loyalty_earn_idx
  ON public_order_loyalty_entries(order_id) WHERE kind = 'earn';
CREATE UNIQUE INDEX IF NOT EXISTS public_order_loyalty_reverse_idx
  ON public_order_loyalty_entries(order_id) WHERE kind = 'reverse';
CREATE INDEX IF NOT EXISTS public_order_loyalty_customer_idx
  ON public_order_loyalty_entries(customer_id, created_at);

DROP VIEW IF EXISTS loyalty_available_balances;
CREATE VIEW loyalty_available_balances AS
  SELECT c.id AS customer_id,
    COALESCE((SELECT SUM(e.points_delta) FROM loyalty_entries e WHERE e.customer_id = c.id), 0)
      + COALESCE((SELECT SUM(p.points_delta) FROM public_order_loyalty_entries p WHERE p.customer_id = c.id), 0)
      - COALESCE((SELECT SUM(r.reward_cost) FROM loyalty_redemptions r WHERE r.customer_id = c.id), 0) AS points
  FROM customers c;
