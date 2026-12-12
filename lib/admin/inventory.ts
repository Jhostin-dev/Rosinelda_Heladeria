import "server-only";
import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client/web";
import { canUseBranch } from "@/lib/branches/repository";
import { validBranchIdentifier } from "@/lib/branches/model";
import type { Staff } from "@/lib/pos/auth";
import { validKey } from "@/lib/pos/model";
import { AdminError, adminWrite } from "./context";
import { integerField } from "./catalog";

export async function updateInventory(db: Client, staff: Staff, form: FormData) {
  const action = form.get("action");
  const branch = form.get("branch");
  const ingredient = form.get("ingredient");
  const key = form.get("key");
  const unit = form.get("unit");
  const reason = String(form.get("reason") ?? "").trim();
  const amount = integerField(form.get("amount"), action === "minimum" ? 0 : 1, 100_000_000);
  if ((action !== "receive" && action !== "minimum") || !validBranchIdentifier(branch)
    || typeof ingredient !== "string" || !/^[\w-]{1,64}$/.test(ingredient) || amount === null
    || (action === "receive" && (!validKey(key) || reason.length < 3 || reason.length > 200 || typeof unit !== "string"))) {
    throw new AdminError("Revisa la sucursal, el ingrediente, la cantidad entera y la referencia.");
  }
  return adminWrite(db, staff, async (tx) => {
    if (!await canUseBranch(tx, staff, branch)) throw new AdminError("No tienes acceso a esta sucursal.", 403);
    const [item] = (await tx.execute({ sql: "SELECT unit FROM ingredients WHERE id=?", args: [ingredient] })).rows;
    if (!item || item.unit !== unit) throw new AdminError("Selecciona la unidad registrada para el ingrediente.");
    if (action === "minimum") {
      await tx.execute({
        sql: `INSERT INTO branch_inventory_minimums(branch_id,ingredient_id,minimum,updated_by) VALUES(?,?,?,?)
          ON CONFLICT(branch_id,ingredient_id) DO UPDATE SET minimum=excluded.minimum,
          updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`,
        args: [branch, ingredient, amount, staff.id],
      });
      return;
    }
    const [prior] = (await tx.execute({
      sql: `SELECT r.staff_id,m.branch_id,m.ingredient_id,m.quantity_delta,m.reason
        FROM inventory_receipts r JOIN stock_movements m ON m.id=r.movement_id WHERE r.request_key=?`,
      args: [String(key)],
    })).rows;
    if (prior) {
      if (prior.staff_id !== staff.id || prior.branch_id !== branch || prior.ingredient_id !== ingredient
        || prior.quantity_delta !== amount || prior.reason !== reason) {
        throw new AdminError("La referencia de solicitud ya se usó con otros datos.", 409);
      }
      return;
    }
    const movement = randomUUID();
    await tx.execute({
      sql: "INSERT INTO stock_movements(id,branch_id,ingredient_id,quantity_delta,reason) VALUES(?,?,?,?,?)",
      args: [movement, branch, ingredient, amount, reason],
    });
    await tx.execute({
      sql: "INSERT INTO inventory_receipts(request_key,movement_id,staff_id) VALUES(?,?,?)",
      args: [String(key), movement, staff.id],
    });
  });
}
