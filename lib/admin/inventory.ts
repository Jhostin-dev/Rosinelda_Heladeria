import "server-only";
import { randomUUID } from "node:crypto";
import type { Client, Transaction } from "@libsql/client/web";
import { canUseBranch } from "@/lib/branches/repository";
import { validBranchIdentifier } from "@/lib/branches/model";
import type { Staff } from "@/lib/pos/auth";
import { validKey } from "@/lib/pos/model";
import { AdminError, adminWrite } from "./context";
import { integerField } from "./catalog";

const maxAmount = 100_000_000;

type PriorOperation =
  | { kind: "receive"; staffId: string; branchId: string; ingredientId: string; quantity: number; reason: string }
  | { kind: "waste"; staffId: string; branchId: string; ingredientId: string; quantity: number; reason: string }
  | {
    kind: "transfer"; staffId: string; fromBranchId: string; toBranchId: string;
    ingredientId: string; quantity: number; reason: string;
  };

async function priorOperation(tx: Transaction, key: string): Promise<PriorOperation | null> {
  const [receipt] = (await tx.execute({
    sql: `SELECT r.staff_id,m.branch_id,m.ingredient_id,m.quantity_delta AS quantity,m.reason
      FROM inventory_receipts r JOIN stock_movements m ON m.id=r.movement_id WHERE r.request_key=?`,
    args: [key],
  })).rows;
  if (receipt) {
    return {
      kind: "receive", staffId: String(receipt.staff_id), branchId: String(receipt.branch_id),
      ingredientId: String(receipt.ingredient_id), quantity: Number(receipt.quantity), reason: String(receipt.reason),
    };
  }
  const [writeoff] = (await tx.execute({
    sql: `SELECT staff_id,branch_id,ingredient_id,quantity,reason FROM inventory_writeoffs WHERE request_key=?`,
    args: [key],
  })).rows;
  if (writeoff) {
    return {
      kind: "waste", staffId: String(writeoff.staff_id), branchId: String(writeoff.branch_id),
      ingredientId: String(writeoff.ingredient_id), quantity: Number(writeoff.quantity), reason: String(writeoff.reason),
    };
  }
  const [transfer] = (await tx.execute({
    sql: `SELECT staff_id,from_branch_id,to_branch_id,ingredient_id,quantity,reason
      FROM inventory_transfers WHERE request_key=?`,
    args: [key],
  })).rows;
  if (transfer) {
    return {
      kind: "transfer", staffId: String(transfer.staff_id), fromBranchId: String(transfer.from_branch_id),
      toBranchId: String(transfer.to_branch_id), ingredientId: String(transfer.ingredient_id),
      quantity: Number(transfer.quantity), reason: String(transfer.reason),
    };
  }
  return null;
}

function conflict(): never {
  throw new AdminError("La referencia de solicitud ya se usó con otros datos.", 409);
}

function sameOperation(prior: PriorOperation, expected: PriorOperation) {
  if (prior.kind !== expected.kind || prior.staffId !== expected.staffId
    || prior.ingredientId !== expected.ingredientId || prior.quantity !== expected.quantity || prior.reason !== expected.reason) {
    return false;
  }
  if (prior.kind === "receive" && expected.kind === "receive") return prior.branchId === expected.branchId;
  if (prior.kind === "waste" && expected.kind === "waste") return prior.branchId === expected.branchId;
  if (prior.kind === "transfer" && expected.kind === "transfer") {
    return prior.fromBranchId === expected.fromBranchId && prior.toBranchId === expected.toBranchId;
  }
  return false;
}

async function ingredientUnit(tx: Transaction, ingredient: string, unit: unknown) {
  const [item] = (await tx.execute({ sql: "SELECT unit FROM ingredients WHERE id=?", args: [ingredient] })).rows;
  if (!item || item.unit !== unit) throw new AdminError("Selecciona la unidad registrada para el ingrediente.");
}

async function available(tx: Transaction, branch: string, ingredient: string) {
  const [row] = (await tx.execute({
    sql: "SELECT COALESCE(available_quantity,0) AS quantity FROM branch_inventory_balances WHERE branch_id=? AND ingredient_id=?",
    args: [branch, ingredient],
  })).rows;
  return Number(row?.quantity ?? 0);
}

async function move(tx: Transaction, branch: string, ingredient: string, delta: number, reason: string) {
  const id = randomUUID();
  await tx.execute({
    sql: "INSERT INTO stock_movements(id,branch_id,ingredient_id,quantity_delta,reason) VALUES(?,?,?,?,?)",
    args: [id, branch, ingredient, delta, reason],
  });
  return id;
}

async function branchNames(tx: Transaction, from: string, to: string) {
  const result = await tx.execute({
    sql: "SELECT id,name FROM branches WHERE id IN (?,?)",
    args: [from, to],
  });
  const names = new Map(result.rows.map((row) => [String(row.id), String(row.name)]));
  if (!names.has(from) || !names.has(to)) throw new AdminError("Selecciona sucursales activas autorizadas.", 403);
  return { from: names.get(from)!, to: names.get(to)! };
}

export async function updateInventory(db: Client, staff: Staff, form: FormData) {
  const action = form.get("action");
  const branch = form.get("branch");
  const toBranch = form.get("toBranch");
  const ingredient = form.get("ingredient");
  const key = form.get("key");
  const unit = form.get("unit");
  const reason = String(form.get("reason") ?? "").trim();
  const writesStock = action === "receive" || action === "waste" || action === "transfer";
  if ((action !== "receive" && action !== "minimum" && action !== "waste" && action !== "transfer")
    || typeof branch !== "string" || typeof ingredient !== "string" || typeof unit !== "string"
    || !validBranchIdentifier(branch) || !/^[\w-]{1,64}$/.test(ingredient)) {
    throw new AdminError("Revisa la operación, la sucursal, el ingrediente y la cantidad entera.");
  }
  if (action === "transfer" && (typeof toBranch !== "string" || !validBranchIdentifier(toBranch) || toBranch === branch)) {
    throw new AdminError("Elige una sucursal de destino distinta y autorizada.");
  }
  const amount = integerField(form.get("amount"), action === "minimum" ? 0 : 1, maxAmount);
  if (amount === null
    || (writesStock && (!validKey(key) || reason.length < 3 || reason.length > 200))) {
    throw new AdminError("Revisa la sucursal, el ingrediente, la cantidad entera y la referencia.");
  }

  return adminWrite(db, staff, async (tx) => {
    if (!await canUseBranch(tx, staff, branch)) throw new AdminError("No tienes acceso a esta sucursal.", 403);
    if (action === "transfer" && !await canUseBranch(tx, staff, String(toBranch))) {
      throw new AdminError("No tienes acceso a la sucursal de destino.", 403);
    }
    await ingredientUnit(tx, ingredient, unit);

    if (action === "minimum") {
      await tx.execute({
        sql: `INSERT INTO branch_inventory_minimums(branch_id,ingredient_id,minimum,updated_by) VALUES(?,?,?,?)
          ON CONFLICT(branch_id,ingredient_id) DO UPDATE SET minimum=excluded.minimum,
          updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`,
        args: [branch, ingredient, amount, staff.id],
      });
      return;
    }

    const expected: PriorOperation = action === "receive"
      ? { kind: "receive", staffId: staff.id, branchId: String(branch), ingredientId: ingredient, quantity: amount, reason }
      : action === "waste"
        ? { kind: "waste", staffId: staff.id, branchId: String(branch), ingredientId: ingredient, quantity: amount, reason }
        : {
          kind: "transfer", staffId: staff.id, fromBranchId: String(branch), toBranchId: String(toBranch),
          ingredientId: ingredient, quantity: amount, reason,
        };
    const prior = await priorOperation(tx, String(key));
    if (prior) {
      if (!sameOperation(prior, expected)) conflict();
      return;
    }

    if (action === "receive") {
      const movement = await move(tx, String(branch), ingredient, amount, reason);
      await tx.execute({
        sql: "INSERT INTO inventory_receipts(request_key,movement_id,staff_id) VALUES(?,?,?)",
        args: [String(key), movement, staff.id],
      });
      return;
    }

    if (amount > await available(tx, String(branch), ingredient)) {
      throw new AdminError("La cantidad supera el stock disponible en la sucursal.", 409);
    }

    if (action === "waste") {
      const movement = await move(tx, String(branch), ingredient, -amount, "Merma: " + reason);
      await tx.execute({
        sql: `INSERT INTO inventory_writeoffs(request_key,writeoff_id,movement_id,branch_id,ingredient_id,quantity,reason,staff_id)
          VALUES(?,?,?,?,?,?,?,?)`,
        args: [String(key), randomUUID(), movement, branch, ingredient, amount, reason, staff.id],
      });
      return;
    }

    const names = await branchNames(tx, String(branch), String(toBranch));
    const outgoing = await move(tx, String(branch), ingredient, -amount, `Transferencia a ${names.to}: ${reason}`);
    const incoming = await move(tx, String(toBranch), ingredient, amount, `Transferencia desde ${names.from}: ${reason}`);
    await tx.execute({
      sql: `INSERT INTO inventory_transfers(request_key,transfer_id,from_branch_id,to_branch_id,ingredient_id,
          quantity,reason,staff_id,out_movement_id,in_movement_id) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      args: [String(key), randomUUID(), branch, String(toBranch), ingredient, amount, reason, staff.id, outgoing, incoming],
    });
  });
}
