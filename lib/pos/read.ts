import "server-only";
import type { Client } from "@libsql/client/web";
import { legacyBranchId } from "@/lib/branches/model";
import type { Staff } from "./auth";
import { invoiceNumber, type Invoice, type Method, type PosView } from "./model";
import { currentTax, rows } from "./sales";

const paymentMethod = "COALESCE(pd.method, CASE p.method WHEN 'simulated_cash' THEN 'cash' ELSE 'card' END)";
const today = `o.created_at >= datetime(date('now','-5 hours'),'+5 hours')
  AND o.created_at < datetime(date('now','-5 hours'),'+29 hours')`;

export async function readPos(db: Client, staff: Staff): Promise<PosView> {
  const rate = await currentTax(db);
  const [products, totals, best, methods, low, recent] = await db.batch([
    `SELECT p.id,p.name,p.price_cents FROM products p
      JOIN categories c ON c.id=p.category_id AND c.active=1 WHERE p.active=1 ORDER BY p.name,p.id`,
    `SELECT COUNT(*) AS count,COALESCE(SUM(o.total_cents),0) AS total
      FROM orders o WHERE o.status='paid' AND ${today}`,
    `SELECT oi.name,SUM(oi.quantity) AS quantity FROM order_items oi
      JOIN orders o ON o.id=oi.order_id WHERE o.status='paid' AND ${today}
      GROUP BY oi.product_id,oi.name ORDER BY quantity DESC,oi.name LIMIT 8`,
    `SELECT ${paymentMethod} AS method,SUM(p.amount_cents) AS total
      FROM payments p JOIN orders o ON o.id=p.order_id LEFT JOIN pos_payment_details pd ON pd.attempt_id=p.attempt_id
      WHERE o.status='paid' AND ${today} GROUP BY ${paymentMethod}`,
    {
      sql: `SELECT i.name,b.unit,b.available_quantity FROM branch_inventory_balances b
        JOIN ingredients i ON i.id=b.ingredient_id
        WHERE b.branch_id=? AND b.available_quantity <= CASE WHEN b.unit='g' THEN 100 ELSE 5 END
        ORDER BY b.available_quantity,i.name LIMIT 12`,
      args: [legacyBranchId],
    },
    `SELECT i.id,i.series_code,i.number,i.total_cents,v.invoice_id AS voided
      FROM invoices i LEFT JOIN invoice_voids v ON v.invoice_id=i.id
      ORDER BY i.issued_at DESC,i.rowid DESC LIMIT 12`,
  ], "read");

  return {
    role: staff.role,
    products: products.rows.map((p) => ({ id: String(p.id), name: String(p.name), price: Number(p.price_cents) })),
    taxBps: rate.bps,
    dashboard: {
      count: Number(totals.rows[0].count), total: Number(totals.rows[0].total),
      products: best.rows.map((p) => ({ name: String(p.name), quantity: Number(p.quantity) })),
      methods: methods.rows.map((p) => ({ method: p.method as Method, total: Number(p.total) })),
      lowStock: low.rows.map((p) => ({ name: String(p.name), unit: String(p.unit), stock: Number(p.available_quantity) })),
      invoices: recent.rows.map((p) => ({ id: String(p.id), label: invoiceNumber(String(p.series_code), Number(p.number)),
        total: Number(p.total_cents), voided: Boolean(p.voided) })),
    },
  };
}

export async function findInvoice(db: Client, series: string, number: number) {
  const [invoice] = await rows(db, "SELECT id FROM invoices WHERE series_code=? AND number=?", [series, number]);
  return invoice ? String(invoice.id) : null;
}

export async function readInvoice(db: Client, id: string): Promise<Invoice | null> {
  const [header, detail] = await db.batch([
    {
      sql: `SELECT i.*,o.subtotal_cents,o.discount_cents,o.tax_bps,o.tax_cents,
        c.account_code,v.reason,${paymentMethod} AS method,pd.tendered_cents,pd.change_cents,pd.transfer_reference
        FROM invoices i JOIN orders o ON o.id=i.order_id JOIN payments p ON p.order_id=o.id
        LEFT JOIN pos_payment_details pd ON pd.attempt_id=p.attempt_id
        LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN invoice_voids v ON v.invoice_id=i.id WHERE i.id=?`,
      args: [id],
    },
    {
      sql: `SELECT d.* FROM order_items d JOIN invoices i ON i.order_id=d.order_id WHERE i.id=? ORDER BY d.line_no`,
      args: [id],
    },
  ], "read");

  const [row] = header.rows;
  if (!row) return null;
  return {
    id, series: String(row.series_code), number: Number(row.number), issuedAt: String(row.issued_at),
    customer: row.account_code ? String(row.account_code) : "Consumidor final",
    method: row.method as Method, subtotal: Number(row.subtotal_cents), discount: Number(row.discount_cents),
    tax: Number(row.tax_cents), taxBps: Number(row.tax_bps), total: Number(row.total_cents),
    change: row.change_cents === null ? null : Number(row.change_cents),
    tendered: row.tendered_cents === null ? null : Number(row.tendered_cents),
    reference: row.transfer_reference === null ? null : String(row.transfer_reference),
    voidReason: row.reason === null ? null : String(row.reason),
    lines: detail.rows.map((line) => ({ name: String(line.name), quantity: Number(line.quantity),
      unitPrice: Number(line.unit_price_cents), subtotal: Number(line.line_subtotal_cents) })),
  };
}
