import "server-only";
import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client/web";
import { listBranches } from "@/lib/branches/repository";
import { hashPassword } from "@/lib/customers/password";
import { normalizeEmail, validEmail } from "@/lib/customers/model";
import type { Staff } from "@/lib/pos/auth";
import type { StaffRole } from "@/lib/pos/model";
import { AdminError, adminWrite, checkAdmin } from "./context";
import {
  createStaffAccount, normalizeStaffUsername, staffIdentifierTaken, staffPasswordProblem, validStaffUsername,
} from "@/lib/pos/accounts";

export type EmployeeView = {
  id: string;
  role: StaffRole;
  active: boolean;
  name: string;
  email: string;
  username: string;
  branches: string;
  createdAt: string;
  lastLoginAt: string | null;
};

async function organizationFor(db: Client, staff: Staff) {
  const access = await listBranches(db, staff);
  if (!access) throw new AdminError("Tu cuenta no pertenece a una organización activa.", 403);
  return access;
}

export async function listEmployees(db: Client, staff: Staff): Promise<EmployeeView[]> {
  await checkAdmin(db, staff);
  const access = await organizationFor(db, staff);
  const rows = await db.execute({
    sql: `SELECT s.id,COALESCE(s.job_role,s.role) AS role,s.active,a.email,a.username,a.display_name,a.created_at,a.last_login_at,
        (SELECT GROUP_CONCAT(b.name, ', ') FROM staff_branch_assignments ba
          JOIN branches b ON b.id=ba.branch_id WHERE ba.staff_id=s.id AND ba.active=1) AS branches
      FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id
      JOIN staff_organizations so ON so.staff_id=s.id
      WHERE so.organization_id=? ORDER BY a.display_name, a.email`,
    args: [access.organizationId],
  });
  return rows.rows.map((row: Row) => ({
    id: String(row.id),
    role: String(row.role) as EmployeeView["role"],
    active: Number(row.active) === 1,
    name: String(row.display_name),
    email: String(row.email),
    username: String(row.username),
    branches: row.branches === null ? "" : String(row.branches),
    createdAt: String(row.created_at),
    lastLoginAt: row.last_login_at === null ? null : String(row.last_login_at),
  }));
}

export async function createEmployee(db: Client, staff: Staff, form: FormData) {
  await checkAdmin(db, staff);
  const access = await organizationFor(db, staff);
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const username = normalizeStaffUsername(String(form.get("username") ?? ""));
  const name = String(form.get("name") ?? "").trim();
  const role = form.get("role");
  const password = String(form.get("password") ?? "");
  const branchIds = [...new Set(form.getAll("branch").map(String))].filter((id) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id));
  if (!validEmail(email)) throw new AdminError("Escribe un correo válido.");
  if (!validStaffUsername(username)) throw new AdminError("El usuario debe tener de 3 a 32 caracteres válidos.");
  if (name.length < 2 || name.length > 80) throw new AdminError("El nombre debe tener de 2 a 80 caracteres.");
  if (role !== "admin" && role !== "cashier" && role !== "kitchen") throw new AdminError("Elige el rol de la cuenta.");
  const passwordIssue = staffPasswordProblem(password);
  if (passwordIssue) throw new AdminError(passwordIssue);
  if ((role === "cashier" || role === "kitchen") && branchIds.length === 0) throw new AdminError("Un cajero o cocinero necesita al menos una sucursal.");
  const allowed = new Set(access.branches.filter((branch) => branch.active).map((branch) => branch.id));
  if (branchIds.some((id) => !allowed.has(id))) throw new AdminError("Una sucursal no pertenece a tu organización.", 403);
  if (await staffIdentifierTaken(db, email, username)) throw new AdminError("Ese correo o usuario ya está en uso.", 409);
  try {
    return await createStaffAccount(db, {
      email, username, displayName: name, password, role: role as StaffRole,
      organizationId: access.organizationId, branchIds, actorId: staff.id, note: "Creado desde administración",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/UNIQUE|duplicad|ya está en uso/i.test(message)) throw new AdminError("Ese correo o usuario ya está en uso.", 409);
    throw error;
  }
}

async function employeeTarget(tx: Pick<Client, "execute">, id: string, organization: string) {
  const [target] = (await tx.execute({
    sql: `SELECT s.id,COALESCE(s.job_role,s.role) AS role,s.active FROM staff_users s JOIN staff_accounts a ON a.staff_id=s.id
      JOIN staff_organizations so ON so.staff_id=s.id WHERE s.id=? AND so.organization_id=?`,
    args: [id, organization],
  })).rows;
  if (!target) throw new AdminError("La cuenta de personal no existe en tu organización.", 404);
  return target;
}

async function assertCanDeactivate(tx: Pick<Client, "execute">, staff: Staff, targetId: string, organization: string) {
  if (targetId === staff.id) throw new AdminError("No puedes desactivar tu propia cuenta.");
  const [target] = (await tx.execute({
    sql: "SELECT COALESCE(job_role,role) AS role FROM staff_users WHERE id=?", args: [targetId],
  })).rows;
  if (target?.role !== "admin") return;
  const [count] = (await tx.execute({
    sql: `SELECT COUNT(*) AS count FROM staff_accounts a JOIN staff_users s ON s.id=a.staff_id
      JOIN staff_organizations so ON so.staff_id=s.id
      WHERE so.organization_id=? AND COALESCE(s.job_role,s.role)='admin' AND s.active=1`,
    args: [organization],
  })).rows;
  if (Number(count?.count ?? 0) <= 1) throw new AdminError("No puedes desactivar al último administrador activo.");
}

export async function updateEmployee(db: Client, staff: Staff, form: FormData) {
  const action = form.get("action");
  const id = String(form.get("id") ?? "");
  if (!/^[\w-]{1,64}$/.test(id)) throw new AdminError("Cuenta de personal inválida.");
  if (action !== "deactivate" && action !== "reactivate" && action !== "password") {
    throw new AdminError("Operación de personal inválida.");
  }
  const password = action === "password" ? String(form.get("password") ?? "") : "";
  if (action === "password") {
    const issue = staffPasswordProblem(password);
    if (issue) throw new AdminError(issue);
  }
  const access = await organizationFor(db, staff);
  return adminWrite(db, staff, async (tx) => {
    const target = await employeeTarget(tx, id, access.organizationId);
    if (action === "deactivate") {
      await assertCanDeactivate(tx, staff, id, access.organizationId);
      await tx.execute({ sql: "UPDATE staff_users SET active=0 WHERE id=?", args: [id] });
      await tx.execute({ sql: "UPDATE staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE staff_id=? AND revoked_at IS NULL", args: [id] });
    } else if (action === "reactivate") {
      await tx.execute({ sql: "UPDATE staff_users SET active=1 WHERE id=?", args: [id] });
    } else {
      await tx.execute({
        sql: "UPDATE staff_accounts SET password_hash=?,password_changed_at=CURRENT_TIMESTAMP WHERE staff_id=?",
        args: [await hashPassword(password), id],
      });
      await tx.execute({ sql: "UPDATE staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE staff_id=? AND revoked_at IS NULL", args: [id] });
    }
    await tx.execute({
      sql: "INSERT INTO staff_account_audit(id,staff_id,event_type,actor_id,note) VALUES(?,?,?,?,?)",
      args: [randomUUID(), id, action === "password" ? "password_reset" : action === "deactivate" ? "deactivated" : "reactivated", staff.id, "Cambio desde administración"],
    });
    return { id, role: target.role };
  });
}
