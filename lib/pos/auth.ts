import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { Client } from "@libsql/client/web";
import type { StaffRole } from "./model";

export const posCookie = "rosinelda_pos";
export const sessionSeconds = 4 * 60 * 60;
const accounts = { admin: "demo-pos-admin", cashier: "demo-pos-cashier", kitchen: "demo-pos-kitchen" } as const;
const maxIpFailures = 10;
const maxIdentifierFailures = 5;
const failureWindow = "15 minutes";

export type Staff = { id: string; role: StaffRole };
export type LoginResult =
  | { token: string; role: StaffRole }
  | { limited: true }
  | { denied: "admin"; role: StaffRole }
  | null;

export function codeLoginEnabled() {
  return process.env.STAFF_CODE_LOGIN !== "0";
}

function codeFor(role: "admin" | "cashier") {
  const code = role === "admin" ? process.env.POS_ADMIN_CODE : process.env.POS_CASHIER_CODE;
  return code && code.length >= 16 ? code : undefined;
}

function equal(first: string, second: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(first), digest(second));
}

export function hashStaffToken(token: string) {
  return createHash("sha256").update("rosinelda-pos-session:" + token).digest("hex");
}

export function hashStaffIp(ip: string) {
  return createHash("sha256").update("rosinelda-staff-ip:" + ip.trim()).digest("hex");
}

export function hashStaffIdentifier(identifier: string) {
  return createHash("sha256").update("rosinelda-staff-login:" + identifier.trim().toLowerCase()).digest("hex");
}

async function activeStaff(db: Client, role: StaffRole): Promise<Staff | null> {
  const result = await db.execute({
    sql: "SELECT id FROM staff_users WHERE id = ? AND COALESCE(job_role,role) = ? AND active = 1",
    args: [accounts[role], role],
  });
  return result.rows.length ? { id: accounts[role], role } : null;
}

export async function staffLoginLimited(db: Client, ipHash: string | null, identifierHash: string | null) {
  const [row] = (await db.execute({
    sql: `SELECT
      (SELECT COUNT(*) FROM staff_login_attempts WHERE ip_hash=? AND outcome='failed' AND created_at>datetime('now',?)) AS ip_count,
      (SELECT COUNT(*) FROM staff_login_attempts WHERE identifier_hash=? AND outcome='failed' AND created_at>datetime('now',?)) AS id_count`,
    args: [ipHash ?? "", "-" + failureWindow, identifierHash ?? "", "-" + failureWindow],
  })).rows;
  return Number(row?.ip_count ?? 0) >= maxIpFailures || Number(row?.id_count ?? 0) >= maxIdentifierFailures;
}

export async function recordStaffAttempt(
  db: Client, ipHash: string | null, identifierHash: string | null, successful: boolean,
) {
  if (!ipHash && !identifierHash) return;
  await db.batch([
    {
      sql: "INSERT INTO staff_login_attempts(ip_hash,outcome,identifier_hash) VALUES(?,?,?)",
      args: [ipHash ?? "unknown", successful ? "success" : "failed", identifierHash],
    },
    { sql: "DELETE FROM staff_login_attempts WHERE created_at<datetime('now','-1 day')", args: [] },
  ], "write");
}

export async function issueStaffSession(db: Client, staff: Staff) {
  const token = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
  const expiresAt = new Date(Date.now() + sessionSeconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  await db.batch([
    { sql: "DELETE FROM staff_sessions WHERE expires_at<CURRENT_TIMESTAMP OR (revoked_at IS NOT NULL AND revoked_at<datetime('now','-30 days'))", args: [] },
    {
      sql: "INSERT INTO staff_sessions(id,token_hash,staff_id,expires_at) VALUES(?,?,?,?)",
      args: [randomUUID(), hashStaffToken(token), staff.id, expiresAt],
    },
  ], "write");
  return { token, role: staff.role };
}

export async function login(db: Client, supplied: string, ip?: string, expectedRole?: StaffRole): Promise<LoginResult> {
  const address = ip?.trim() ? hashStaffIp(ip) : null;
  if (await staffLoginLimited(db, address, null)) return { limited: true };

  let staff: Staff | null = null;
  for (const role of ["admin", "cashier"] as const) {
    const code = codeFor(role);
    if (!code || !equal(code, supplied)) continue;
    staff = await activeStaff(db, role);
    break;
  }

  await recordStaffAttempt(db, address, null, Boolean(staff));
  if (!staff) return null;
  if (expectedRole === "admin" && staff.role !== "admin") return { denied: "admin", role: staff.role };
  return issueStaffSession(db, staff);
}

export async function loginAsRole(db: Client, role: StaffRole, ip?: string): Promise<LoginResult> {
  const address = ip?.trim() ? hashStaffIp(ip) : null;
  const staff = await activeStaff(db, role);
  await recordStaffAttempt(db, address, null, Boolean(staff));
  return staff ? issueStaffSession(db, staff) : null;
}

export async function authenticate(db: Client, cookie?: string) {
  if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return null;
  const [row] = (await db.execute({
    sql: `SELECT s.id,COALESCE(s.job_role,s.role) AS role FROM staff_sessions ss JOIN staff_users s ON s.id=ss.staff_id
      WHERE ss.token_hash=? AND ss.revoked_at IS NULL AND ss.expires_at>CURRENT_TIMESTAMP AND s.active=1`,
    args: [hashStaffToken(cookie)],
  })).rows;
  return row ? { id: String(row.id), role: String(row.role) as StaffRole } : null;
}

export async function logout(db: Client, cookie?: string) {
  if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) return;
  await db.execute({
    sql: "UPDATE staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL",
    args: [hashStaffToken(cookie)],
  });
}
