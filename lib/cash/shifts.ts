import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, Row, Transaction } from "@libsql/client/web";
import { canUseBranch, listBranches } from "@/lib/branches/repository";
import type { Staff } from "@/lib/pos/auth";

export class ShiftError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

export type ShiftStatus = "open" | "closed";

export type ShiftView = {
  id: string;
  branchId: string;
  branchName: string;
  staffId: string;
  staffName: string;
  status: ShiftStatus;
  openingCash: number;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
  closedByName: string | null;
};

export type ShiftCashier = { id: string; name: string };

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

function mapShift(row: Row): ShiftView {
  return {
    id: String(row.id),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name),
    staffId: String(row.staff_id),
    staffName: String(row.staff_name),
    status: String(row.status) as ShiftStatus,
    openingCash: Number(row.opening_cash_cents),
    expectedCash: row.expected_cash_cents === null ? null : Number(row.expected_cash_cents),
    countedCash: row.counted_cash_cents === null ? null : Number(row.counted_cash_cents),
    difference: row.difference_cents === null ? null : Number(row.difference_cents),
    notes: row.notes === null ? null : String(row.notes),
    openedAt: String(row.opened_at),
    closedAt: row.closed_at === null ? null : String(row.closed_at),
    closedByName: row.closed_name === null ? null : String(row.closed_name),
  };
}

const shiftSelect = `SELECT s.*,b.name AS branch_name,st.display_name AS staff_name,ct.display_name AS closed_name
  FROM cash_shifts s
  JOIN branches b ON b.id=s.branch_id
  JOIN staff_organizations st ON st.staff_id=s.staff_id
  LEFT JOIN staff_organizations ct ON ct.staff_id=s.closed_by`;

export async function listShifts(db: Client, staff: Staff, branchId?: string, range?: { from: string; to: string }) {
  const access = await listBranches(db, staff);
  if (!access) throw new ShiftError("Tu cuenta no pertenece a una organización activa.", 403);
  const branches = access.branches.filter((branch) => branch.active)
    .map((branch) => ({ id: branch.id, code: branch.code, name: branch.name }));
  const ids = branchId ? [branchId] : branches.map((branch) => branch.id);
  if (branchId && !await canUseBranch(db, staff, branchId)) throw new ShiftError("No tienes acceso a esta sucursal.", 403);
  const cashiers = staff.role === "admin" ? (await db.execute({
    sql: `SELECT s.id,so.display_name FROM staff_users s
      JOIN staff_organizations so ON so.staff_id=s.id
      WHERE so.organization_id=? AND s.active=1 AND COALESCE(s.job_role,s.role)='cashier'
      ORDER BY so.display_name,s.id`,
    args: [access.organizationId],
  })).rows.map((row) => ({ id: String(row.id), name: String(row.display_name) })) : [];
  if (!ids.length) return { branches, shifts: [] as ShiftView[], open: null as ShiftView | null, cashiers };
  const slots = ids.map(() => "?").join(",");
  const args: (string | number)[] = [...ids];
  let filter = ` WHERE s.branch_id IN (${slots})`;
  if (staff.role !== "admin") {
    filter += " AND s.staff_id=?";
    args.push(staff.id);
  }
  if (range) {
    filter += " AND date(s.opened_at,'-5 hours') BETWEEN ? AND ?";
    args.push(range.from, range.to);
  }
  const result = await db.execute({
    sql: shiftSelect + filter + " ORDER BY s.opened_at DESC,s.id DESC LIMIT 40",
    args,
  });
  const shifts = result.rows.map(mapShift);
  return { branches, shifts, open: shifts.find((shift) => shift.status === "open") ?? null, cashiers };
}

async function readShift(db: Client | Transaction, id: string) {
  const result = await db.execute({ sql: shiftSelect + " WHERE s.id=?", args: [id] });
  return result.rows[0] ? mapShift(result.rows[0]) : null;
}

export async function openShift(db: Client, staff: Staff, input: {
  branchId: string;
  staffId: string;
  openingCash: number;
  key: string;
  note?: string;
}) {
  if (staff.role !== "admin") throw new ShiftError("Solo administración puede abrir turnos.", 403);
  if (!/^[\w-]{1,64}$/.test(input.staffId)) throw new ShiftError("Selecciona un cajero válido.", 400);
  if (!Number.isInteger(input.openingCash) || input.openingCash < 0) throw new ShiftError("El fondo inicial no es válido.", 400);
  const note = input.note?.trim() ?? "";
  if (note.length > 200) throw new ShiftError("La observación no puede superar los 200 caracteres.", 400);

  return write(db, async (tx) => {
    if (!await canUseBranch(tx, staff, input.branchId)) throw new ShiftError("No tienes acceso a esta sucursal.", 403);
    const [target] = (await tx.execute({
      sql: `SELECT 1 FROM staff_users s
        JOIN staff_organizations so ON so.staff_id=s.id
        LEFT JOIN staff_branch_assignments a ON a.staff_id=s.id AND a.branch_id=? AND a.active=1
        WHERE s.id=? AND s.active=1 AND COALESCE(s.job_role,s.role) IN ('cashier','admin')
          AND (COALESCE(s.job_role,s.role)='admin' OR a.active=1)
          AND so.organization_id=(SELECT organization_id FROM staff_organizations WHERE staff_id=?)`,
      args: [input.branchId, input.staffId, staff.id],
    })).rows;
    if (!target) throw new ShiftError("La cuenta no está activa o no tiene acceso a esa sucursal.", 403);
    const prior = await tx.execute({ sql: "SELECT id FROM cash_shifts WHERE open_key=?", args: [input.key] });
    if (prior.rows.length) {
      const existing = await readShift(tx, String(prior.rows[0].id));
      if (!existing || existing.branchId !== input.branchId || existing.staffId !== input.staffId) {
        throw new ShiftError("Esta solicitud ya se usó para otro turno.");
      }
      return existing;
    }

    const [open] = await tx.execute({
      sql: "SELECT id FROM cash_shifts WHERE branch_id=? AND staff_id=? AND status='open' LIMIT 1",
      args: [input.branchId, input.staffId],
    }).then((result) => result.rows);
    if (open) throw new ShiftError("Ese cajero ya tiene un turno abierto en esta sucursal.", 409);

    const id = randomUUID();
    try {
      await tx.execute({
        sql: `INSERT INTO cash_shifts(id,open_key,branch_id,staff_id,status,opening_cash_cents,notes)
          VALUES (?,?,?,?,'open',?,?)`,
        args: [id, input.key, input.branchId, input.staffId, input.openingCash, note || null],
      });
    } catch (error) {
      if (!/UNIQUE/i.test(String(error))) throw error;
      const repeated = await tx.execute({ sql: "SELECT id FROM cash_shifts WHERE open_key=?", args: [input.key] });
      if (!repeated.rows.length) throw new ShiftError("Ese cajero ya tiene un turno abierto en esta sucursal.", 409);
      const existing = await readShift(tx, String(repeated.rows[0].id));
      if (!existing || existing.branchId !== input.branchId || existing.staffId !== input.staffId) {
        throw new ShiftError("Esta solicitud ya se usó para otro turno.");
      }
      return existing;
    }
    await tx.execute({
      sql: `INSERT INTO cash_shift_events(id,shift_id,event_type,staff_id,request_key,note)
        VALUES (?,?,'opened',?,?,?)`,
      args: [randomUUID(), id, staff.id, input.key + ":opened", note || null],
    });
    const saved = await readShift(tx, id);
    if (!saved) throw new ShiftError("No se pudo abrir el turno.", 503);
    return saved;
  });
}

export async function closeShift(db: Client, staff: Staff, input: {
  shiftId: string;
  countedCash: number;
  key: string;
  notes?: string;
}) {
  if (staff.role !== "admin") throw new ShiftError("Solo administración puede cerrar y conciliar turnos.", 403);
  if (!Number.isInteger(input.countedCash) || input.countedCash < 0) throw new ShiftError("El efectivo contado no es válido.", 400);
  const notes = input.notes?.trim() ?? "";
  if (notes.length > 200) throw new ShiftError("La observación no puede superar los 200 caracteres.", 400);

  return write(db, async (tx) => {
    const [shift] = await tx.execute({ sql: "SELECT * FROM cash_shifts WHERE id=?", args: [input.shiftId] }).then((result) => result.rows);
    if (!shift) throw new ShiftError("No se encontró el turno.", 404);
    if (!await canUseBranch(tx, staff, String(shift.branch_id))) throw new ShiftError("No tienes acceso a esta sucursal.", 403);
    if (shift.status === "closed") {
      const existing = await readShift(tx, input.shiftId);
      if (!existing) throw new ShiftError("No se encontró el turno.", 404);
      return existing;
    }
    if ((await tx.execute({ sql: "SELECT 1 FROM cash_shifts WHERE close_key=?", args: [input.key] })).rows.length) {
      throw new ShiftError("Esta confirmación ya se usó para otro turno.");
    }

    const [sales] = await tx.execute({
      sql: `SELECT COALESCE(SUM(p.amount_cents),0) AS total
        FROM payments p JOIN orders o ON o.id=p.order_id
        LEFT JOIN pos_payment_details pd ON pd.attempt_id=p.attempt_id
        WHERE o.shift_id=? AND o.status='paid'
          AND COALESCE(pd.method, CASE p.method WHEN 'simulated_cash' THEN 'cash' ELSE 'card' END)='cash'`,
      args: [input.shiftId],
    }).then((result) => result.rows);
    const [spent] = await tx.execute({
      sql: `SELECT COALESCE(SUM(amount_cents),0) AS total FROM expenses
        WHERE branch_id=? AND payment_method='cash' AND status='active'
          AND created_at >= ? AND created_at <= CURRENT_TIMESTAMP`,
      args: [String(shift.branch_id), String(shift.opened_at)],
    }).then((result) => result.rows);
    const expected = Number(shift.opening_cash_cents) + Number(sales.total) - Number(spent.total);
    const difference = input.countedCash - expected;
    const closeKey = input.key;

    let closed;
    try {
      closed = await tx.execute({
        sql: `UPDATE cash_shifts SET status='closed',close_key=?,expected_cash_cents=?,counted_cash_cents=?,
          difference_cents=?,notes=COALESCE(NULLIF(?,''),notes),closed_at=CURRENT_TIMESTAMP,closed_by=?
          WHERE id=? AND status='open'`,
        args: [closeKey, expected, input.countedCash, difference, notes, staff.id, input.shiftId],
      });
    } catch (error) {
      if (/UNIQUE/i.test(String(error))) throw new ShiftError("Esta confirmación ya se usó para otro turno.");
      throw error;
    }
    if (closed.rowsAffected === 0) {
      const current = await readShift(tx, input.shiftId);
      if (current?.status === "closed") return current;
      throw new ShiftError("El turno ya fue cerrado.", 409);
    }
    await tx.execute({
      sql: `INSERT INTO cash_shift_events(id,shift_id,event_type,staff_id,request_key,note)
        VALUES (?,?,'closed',?,?,?)`,
      args: [randomUUID(), input.shiftId, staff.id, closeKey + ":closed", notes || null],
    });
    const saved = await readShift(tx, input.shiftId);
    if (!saved) throw new ShiftError("No se pudo cerrar el turno.", 503);
    return saved;
  });
}
