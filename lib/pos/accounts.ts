import "server-only";
import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client/web";
import { hashPassword, verifyMissingAccount, verifyPassword } from "@/lib/customers/password";
import { normalizeEmail, validEmail } from "@/lib/customers/model";
import {
  hashStaffIdentifier, hashStaffIp, issueStaffSession, recordStaffAttempt, staffLoginLimited,
  type Staff,
} from "./auth";
import type { StaffRole } from "./model";

export type StaffCredentialResult =
  | { status: "ok"; token: string; role: StaffRole }
  | { status: "invalid"; matched: boolean }
  | { status: "limited" };

export function normalizeStaffUsername(value: string) {
  return value.trim().toLowerCase();
}

export function validStaffUsername(value: string) {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalizeStaffUsername(value));
}

export function staffPasswordProblem(value: string) {
  if (typeof value !== "string" || value.length < 12) return "La contraseña debe tener al menos 12 caracteres.";
  if (value.length > 128) return "La contraseña no puede superar los 128 caracteres.";
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return "La contraseña debe incluir letras y números.";
  return null;
}

export async function staffIdentifierTaken(db: Client, email: string, username: string) {
  const [staff] = (await db.execute({
    sql: "SELECT 1 FROM staff_accounts WHERE email=? COLLATE NOCASE OR username=? COLLATE NOCASE",
    args: [email, username],
  })).rows;
  if (staff) return true;
  const [customer] = (await db.execute({
    sql: "SELECT 1 FROM customer_accounts WHERE email=? COLLATE NOCASE",
    args: [email],
  })).rows;
  return Boolean(customer);
}

export async function createStaffAccount(db: Client, input: {
  id?: string;
  email: string;
  username: string;
  displayName: string;
  password: string;
  role: StaffRole;
  organizationId: string;
  branchIds?: string[];
  actorId?: string | null;
  note?: string;
}) {
  const email = normalizeEmail(input.email);
  const username = normalizeStaffUsername(input.username);
  const displayName = input.displayName.trim();
  if (!validEmail(email)) throw new Error("Correo de personal inválido.");
  if (!validStaffUsername(username)) throw new Error("El usuario debe tener de 3 a 32 caracteres: letras, números, punto, guion o guion bajo.");
  if (displayName.length < 2 || displayName.length > 80) throw new Error("El nombre debe tener de 2 a 80 caracteres.");
  const passwordIssue = staffPasswordProblem(input.password);
  if (passwordIssue) throw new Error(passwordIssue);
  if (await staffIdentifierTaken(db, email, username)) throw new Error("El correo o usuario ya está en uso.");

  const id = input.id ?? randomUUID();
  const passwordHash = await hashPassword(input.password);
  const baseRole = input.role === "kitchen" ? "cashier" : input.role;
  const jobRole = input.role === "kitchen" ? "kitchen" : null;
  const tx = await db.transaction("write");
  try {
    await tx.execute({
      sql: "INSERT INTO staff_users(id,auth_subject,role,active,job_role) VALUES(?,?,?,1,?)",
      args: [id, "staff:" + id, baseRole, jobRole],
    });
    await tx.execute({
      sql: `INSERT INTO staff_accounts(staff_id,email,username,password_hash,display_name)
        VALUES(?,?,?,?,?)`,
      args: [id, email, username, passwordHash, displayName],
    });
    await tx.execute({
      sql: "INSERT INTO staff_organizations(staff_id,organization_id,display_name) VALUES(?,?,?)",
      args: [id, input.organizationId, displayName],
    });
    for (const branchId of new Set(input.branchIds ?? [])) {
      await tx.execute({
        sql: `INSERT INTO staff_branch_assignments(staff_id,branch_id,organization_id,active,updated_by)
          VALUES(?,?,?,1,?)`,
        args: [id, branchId, input.organizationId, input.actorId ?? id],
      });
    }
    await tx.execute({
      sql: "INSERT INTO staff_account_audit(id,staff_id,event_type,actor_id,note) VALUES(?,?,'created',?,?)",
      args: [randomUUID(), id, input.actorId ?? null, input.note ?? null],
    });
    await tx.commit();
    return { id, email, username, displayName, role: input.role };
  } catch (error) {
    if (!tx.closed) await tx.rollback();
    throw error;
  }
}

export async function loginStaffWithPassword(db: Client, input: {
  identifier: string;
  password: string;
  ip?: string;
}): Promise<StaffCredentialResult> {
  const identifier = input.identifier.trim();
  const normalizedEmail = normalizeEmail(identifier);
  const normalizedUsername = normalizeStaffUsername(identifier);
  const identifierHash = hashStaffIdentifier(normalizedEmail || normalizedUsername);
  const address = input.ip?.trim() ? hashStaffIp(input.ip) : null;

  const [row] = (await db.execute({
    sql: `SELECT u.id,COALESCE(u.job_role,u.role) AS role,u.active,a.password_hash
      FROM staff_accounts a JOIN staff_users u ON u.id=a.staff_id
      WHERE a.email=? COLLATE NOCASE OR a.username=? COLLATE NOCASE`,
    args: [normalizedEmail, normalizedUsername],
  })).rows;
  if (!row) {
    await verifyMissingAccount(input.password);
    return { status: "invalid", matched: false };
  }
  if (await staffLoginLimited(db, address, identifierHash)) return { status: "limited" };
  const valid = await verifyPassword(input.password, String(row.password_hash));
  const active = Boolean(row.active);
  await recordStaffAttempt(db, address, identifierHash, valid && active);
  if (!valid || !active) return { status: "invalid", matched: true };

  const staff: Staff = { id: String(row.id), role: String(row.role) as StaffRole };
  await db.execute({
    sql: "UPDATE staff_accounts SET last_login_at=CURRENT_TIMESTAMP WHERE staff_id=?",
    args: [staff.id],
  });
  const session = await issueStaffSession(db, staff);
  return { status: "ok", ...session };
}
