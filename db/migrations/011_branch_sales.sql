ALTER TABLE orders ADD COLUMN branch_id TEXT REFERENCES branches(id);

CREATE INDEX IF NOT EXISTS orders_branch_idx
  ON orders(branch_id, status, created_at);

-- Las ventas heredadas pertenecen al único local que operaba la caja.
UPDATE orders
SET branch_id = (SELECT id FROM branches WHERE code = 'L01' AND active = 1 LIMIT 1)
WHERE branch_id IS NULL
  AND EXISTS (SELECT 1 FROM branches WHERE code = 'L01' AND active = 1);
