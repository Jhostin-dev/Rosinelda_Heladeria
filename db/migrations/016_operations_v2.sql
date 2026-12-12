-- Operaciones v2: índices de consulta del dashboard y escrituras auditadas
-- de inventario (mermas y transferencias entre sucursales).

CREATE INDEX IF NOT EXISTS public_orders_branch_confirmed_idx
  ON public_orders(branch_id, confirmed_at) WHERE confirmed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS public_orders_branch_ready_idx
  ON public_orders(branch_id, ready_at) WHERE ready_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS order_items_product_idx
  ON order_items(product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS public_order_items_product_idx
  ON public_order_items(product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_movements_branch_created_idx
  ON stock_movements(branch_id, created_at);

CREATE TABLE IF NOT EXISTS inventory_writeoffs (
  request_key TEXT PRIMARY KEY NOT NULL,
  writeoff_id TEXT NOT NULL UNIQUE,
  movement_id TEXT NOT NULL UNIQUE REFERENCES stock_movements(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100000000),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 200),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id)
) STRICT;

CREATE INDEX IF NOT EXISTS inventory_writeoffs_branch_idx
  ON inventory_writeoffs(branch_id, created_at);

CREATE TABLE IF NOT EXISTS inventory_transfers (
  request_key TEXT PRIMARY KEY NOT NULL,
  transfer_id TEXT NOT NULL UNIQUE,
  from_branch_id TEXT NOT NULL REFERENCES branches(id),
  to_branch_id TEXT NOT NULL REFERENCES branches(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100000000),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 200),
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  out_movement_id TEXT NOT NULL UNIQUE REFERENCES stock_movements(id),
  in_movement_id TEXT NOT NULL UNIQUE REFERENCES stock_movements(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (from_branch_id <> to_branch_id),
  FOREIGN KEY (out_movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id),
  FOREIGN KEY (in_movement_id, ingredient_id) REFERENCES stock_movements(id, ingredient_id)
) STRICT;

CREATE INDEX IF NOT EXISTS inventory_transfers_from_idx
  ON inventory_transfers(from_branch_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_transfers_to_idx
  ON inventory_transfers(to_branch_id, created_at);
