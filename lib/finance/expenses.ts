import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, Row, Transaction } from "@libsql/client/web";
import { canUseBranch } from "@/lib/branches/repository";
import type { Staff } from "@/lib/pos/auth";

export class ExpenseError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type ExpenseView = {
  id: string;
  branchId: string;
  branchName: string;
  category: string;
  description: string;
  amount: number;
  method: "cash" | "card" | "transfer";
  date: string;
  status: "active" | "void";
  voidReason: string | null;
  createdBy: string;
  createdAt: string;
};

async function write<T>(db: Client, operation: (tx: Transaction) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let tx: Transaction | undefined;
    try {
      tx = await db.transaction("write");
      const result = await operation(tx);
      await tx.commit();
      return result;
    } catch (error) {
      if (tx && !tx.closed) await tx.rollback();
      const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
      if (attempt >= 4 || !/SQLITE_(BUSY|LOCKED)/.test(code)) throw error;
      await delay(75 * 2 ** attempt);
    }
  }
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}

function mapExpense(row: Row): ExpenseView {
  return {
    id: String(row.id),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name),
    category: String(row.category),
    description: String(row.description),
    amount: Number(row.amount_cents),
    method: String(row.payment_method) as ExpenseView["method"],
    date: String(row.expense_date),
    status: String(row.status) as ExpenseView["status"],
    voidReason: row.void_reason === null ? null : String(row.void_reason),
    createdBy: String(row.created_name),
    createdAt: String(row.created_at),
  };
}

const expenseSelect = `SELECT e.*,b.name AS branch_name,so.display_name AS created_name
  FROM expenses e JOIN branches b ON b.id=e.branch_id
  JOIN staff_organizations so ON so.staff_id=e.created_by`;

export async function listExpenses(db: Client, staff: Staff, range: { from: string; to: string; branchId?: string }) {
  if (staff.role !== "admin") throw new ExpenseError("Solo administración puede consultar gastos.", 403);
  if (!validDate(range.from) || !validDate(range.to) || range.from > range.to) {
    throw new ExpenseError("El rango de fechas no es válido.", 400);
  }
  const args: (string | number)[] = [range.from, range.to];
  let filter = " WHERE e.expense_date BETWEEN ? AND ?";
  if (range.branchId) {
    if (!await canUseBranch(db, staff, range.branchId)) throw new ExpenseError("No tienes acceso a esta sucursal.", 403);
    filter += " AND e.branch_id=?";
    args.push(range.branchId);
  }
  const result = await db.execute({
    sql: expenseSelect + filter + " ORDER BY e.expense_date DESC,e.created_at DESC LIMIT 100",
    args,
  });
  return result.rows.map(mapExpense);
}

export async function createExpense(db: Client, staff: Staff, input: {
  key: string;
  branchId: string;
  category: string;
  description: string;
  amount: number;
  method: "cash" | "card" | "transfer";
  date: string;
  note?: string;
}) {
  if (staff.role !== "admin") throw new ExpenseError("Solo administración puede registrar gastos.", 403);
  const category = input.category.trim();
  const description = input.description.trim();
  const note = input.note?.trim() ?? "";
  if (category.length < 2 || category.length > 40) throw new ExpenseError("La categoría debe tener entre 2 y 40 caracteres.", 400);
  if (description.length < 3 || description.length > 200) throw new ExpenseError("La descripción debe tener entre 3 y 200 caracteres.", 400);
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new ExpenseError("El importe del gasto no es válido.", 400);
  if (!validDate(input.date)) throw new ExpenseError("La fecha del gasto no es válida.", 400);
  if (note.length > 200) throw new ExpenseError("La observación no puede superar los 200 caracteres.", 400);

  return write(db, async (tx) => {
    if (!await canUseBranch(tx, staff, input.branchId)) throw new ExpenseError("No tienes acceso a esta sucursal.", 403);
    const prior = await tx.execute({ sql: "SELECT id FROM expenses WHERE expense_key=?", args: [input.key] });
    if (prior.rows.length) {
      const [existing] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [String(prior.rows[0].id)] }).then((result) => result.rows);
      if (!existing) throw new ExpenseError("No se encontró el gasto existente.", 503);
      return mapExpense(existing);
    }

    const id = randomUUID();
    try {
      await tx.execute({
        sql: `INSERT INTO expenses(id,expense_key,branch_id,category,description,amount_cents,payment_method,expense_date,created_by)
          VALUES (?,?,?,?,?,?,?,?,?)`,
        args: [id, input.key, input.branchId, category, description, input.amount, input.method, input.date, staff.id],
      });
    } catch (error) {
      if (!/UNIQUE/i.test(String(error))) throw error;
      const repeated = await tx.execute({ sql: "SELECT id FROM expenses WHERE expense_key=?", args: [input.key] });
      if (!repeated.rows.length) throw new ExpenseError("No se pudo registrar el gasto.", 503);
      const [existing] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [String(repeated.rows[0].id)] }).then((result) => result.rows);
      if (!existing) throw new ExpenseError("No se encontró el gasto existente.", 503);
      return mapExpense(existing);
    }
    await tx.execute({
      sql: `INSERT INTO expense_audit_events(id,expense_id,event_type,staff_id,request_key,reason)
        VALUES (?,?,'created',?,?,?)`,
      args: [randomUUID(), id, staff.id, input.key + ":created", note || null],
    });
    const [saved] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [id] }).then((result) => result.rows);
    if (!saved) throw new ExpenseError("No se pudo registrar el gasto.", 503);
    return mapExpense(saved);
  });
}

export async function voidExpense(db: Client, staff: Staff, input: { id: string; key: string; reason: string }) {
  if (staff.role !== "admin") throw new ExpenseError("Solo administración puede anular gastos.", 403);
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > 200) throw new ExpenseError("Escribe un motivo de 3 a 200 caracteres.", 400);

  return write(db, async (tx) => {
    const [expense] = await tx.execute({ sql: "SELECT * FROM expenses WHERE id=?", args: [input.id] }).then((result) => result.rows);
    if (!expense) throw new ExpenseError("No se encontró el gasto.", 404);
    if (!await canUseBranch(tx, staff, String(expense.branch_id))) throw new ExpenseError("No tienes acceso a esta sucursal.", 403);
    if (expense.status === "void") {
      const [existing] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [input.id] }).then((result) => result.rows);
      if (!existing) throw new ExpenseError("No se encontró el gasto.", 404);
      return mapExpense(existing);
    }
    const voided = await tx.execute({
      sql: `UPDATE expenses SET status='void',void_reason=?,voided_by=?,voided_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='active'`,
      args: [reason, staff.id, input.id],
    });
    if (voided.rowsAffected === 0) {
      const [existing] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [input.id] }).then((result) => result.rows);
      if (existing?.status === "void") return mapExpense(existing);
      throw new ExpenseError("El gasto ya fue anulado.", 409);
    }
    await tx.execute({
      sql: `INSERT INTO expense_audit_events(id,expense_id,event_type,staff_id,request_key,reason)
        VALUES (?,?,'voided',?,?,?)`,
      args: [randomUUID(), input.id, staff.id, input.key + ":voided", reason],
    });
    const [saved] = await tx.execute({ sql: expenseSelect + " WHERE e.id=?", args: [input.id] }).then((result) => result.rows);
    if (!saved) throw new ExpenseError("No se pudo anular el gasto.", 503);
    return mapExpense(saved);
  });
}
