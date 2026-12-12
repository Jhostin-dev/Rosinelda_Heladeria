import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { Client } from "@libsql/client/web";
import type { StaffRole } from "./model";

export const posCookie = "rosinelda_pos";
export const sessionSeconds = 4 * 60 * 60;
const accounts = { admin: "demo-pos-admin", cashier: "demo-pos-cashier" } as const;
const maxFailures = 10;
const failureWindow = "15 minutes";

export type Staff = { id: string; role: StaffRole };
export type LoginResult =
  | { token: string; role: StaffRole }
  | { limited: true }
  | { denied: "admin"; role: StaffRole }
  | null;

function codeFor(role: StaffRole) {
  const code = role === "admin" ? process.env.POS_ADMIN_CODE : process.env.POS_CASHIER_CODE;
  return code && code.length >= 16 ? code : undefined;
}

function equal(first: string, second: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(first), digest(second));
}

function tokenHash(token: string) {
  return createHash("sha256").update("rosinelda-pos-session:" + token).digest("hex");
}

function ipHash(ip: string) {
  return createHash("sha256").update("rosinelda-staff-ip:" + ip.trim()).digest("hex");
}

async function activeStaff(db: Client, role: StaffRole): Promise<Staff | null> {
  const result = await db.execute({
    sql: "SELECT id FROM staff_users WHERE id = ? AND role = ? AND active = 1",
    args: [accounts[role], role],
  });
  return result.rows.length ? { id: accounts[role], role } : null;
}

async function recordAttempt(db: Client, address: string | null, successful: boolean) {
  if (!address) return;
  await db.batch([
    { sql: "INSERT INTO staff_login_attempts(ip_hash,outcome) VALUES(?,?)", args: [address, successful ? "success" : "failed"] },
    { sql: "DELETE FROM staff_login_attempts WHERE created_at<datetime('now','-1 day')", args: [] },
  ], "write");
}

async function openSession(db: Client, staff: Staff) {
  const token = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
  const expiresAt = new Date(Date.now() + sessionSeconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  await db.batch([
    { sql: "DELETE FROM staff_sessions WHERE expires_at<CURRENT_TIMESTAMP OR (revoked_at IS NOT NULL AND revoked_at<datetime('now','-30 days'))", args: [] },
    {
      sql: "INSERT INTO staff_sessions(id,token_hash,staff_id,expires_at) VALUES(?,?,?,?)",
      args: [randomUUID(), tokenHash(token), staff.id, expiresAt],
    },
  ], "write");
  return { token, role: staff.role };
}

export async function login(db: Client, supplied: string, ip?: string, expectedRole?: StaffRole): Promise<LoginResult> {
  const address = ip?.trim() ? ipHash(ip) : null;
  if (address) {
    const [recent] = (await db.execute({
      sql: "SELECT COUNT(*) AS count FROM staff_login_attempts WHERE ip_hash=? AND outcome='failed' AND created_at>datetime('now',?)",
      args: [address, "-" + failureWindow],
    })).rows;
    if (Number(recent?.count ?? 0) >= maxFailures) return { limited: true };
  }

  let staff: Staff | null = null;
  for (const role of ["admin", "cashier"] as const) {
    const code = codeFor(role);
    if (!code || !equal(code, supplied)) continue;
    staff = await activeStaff(db, role);
    break;
  }

  await recordAttempt(db, address, Boolean(staff));
  if (!staff) return null;
  if (expectedRole === "admin" && staff.role !== "admin") return { denied: "admin", role: staff.role };
  return openSession(db, staff);
}

export async function loginAsRole(db: Client, role: StaffRole, ip?: string): Promise<LoginResult> {
  const address = ip?.trim() ? ipHash(ip) : null;
  const staff = await activeStaff(db, role);
  await recordAttempt(db, address, Boolean(staff));
  return staff ? openSession(db, staff) : null;
}

export async function authenticate(db: Client, cookie?: string) {
  if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return null;
  const [row] = (await db.execute({
    sql: `SELECT s.id,s.role FROM staff_sessions ss JOIN staff_users s ON s.id=ss.staff_id
      WHERE ss.token_hash=? AND ss.revoked_at IS NULL AND ss.expires_at>CURRENT_TIMESTAMP AND s.active=1`,
    args: [tokenHash(cookie)],
  })).rows;
  return row ? { id: String(row.id), role: String(row.role) as StaffRole } : null;
}

export async function logout(db: Client, cookie?: string) {
  if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return;
  await db.execute({
    sql: "UPDATE staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL",
    args: [tokenHash(cookie)],
  });
}
