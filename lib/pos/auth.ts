import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Client } from "@libsql/client/web";
import type { StaffRole } from "./model";

export const posCookie = "rosinelda_pos";
export const sessionSeconds = 4 * 60 * 60;
const accounts = { admin: "demo-pos-admin", cashier: "demo-pos-cashier" } as const;

export type Staff = { id: string; role: StaffRole };

function codeFor(role: StaffRole) {
  const code = role === "admin" ? process.env.POS_ADMIN_CODE : process.env.POS_CASHIER_CODE;
  return code && code.length >= 16 ? code : undefined;
}

function equal(first: string, second: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(first), digest(second));
}

function sign(code: string, payload: string) {
  return createHmac("sha256", code).update("rosinelda-pos-session:" + payload).digest("hex");
}

async function activeStaff(db: Client, role: StaffRole): Promise<Staff | null> {
  const result = await db.execute({
    sql: "SELECT id FROM staff_users WHERE id = ? AND role = ? AND active = 1",
    args: [accounts[role], role],
  });
  return result.rows.length ? { id: accounts[role], role } : null;
}

export async function login(db: Client, supplied: string) {
  for (const role of ["admin", "cashier"] as const) {
    const code = codeFor(role);
    if (!code || !equal(code, supplied)) continue;
    if (!await activeStaff(db, role)) return null;

    const payload = role + "." + (Math.floor(Date.now() / 1000) + sessionSeconds);
    return payload + "." + sign(code, payload);
  }
  return null;
}

export async function authenticate(db: Client, cookie?: string) {
  const match = /^(admin|cashier)\.(\d{10})\.([a-f0-9]{64})$/.exec(cookie ?? "");
  if (!match || Number(match[2]) <= Math.floor(Date.now() / 1000)) return null;
  const role = match[1] as StaffRole;
  const code = codeFor(role);
  if (!code || !equal(match[3], sign(code, role + "." + match[2]))) return null;
  return activeStaff(db, role);
}
