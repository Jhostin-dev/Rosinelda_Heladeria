import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import type { Client, Transaction } from "@libsql/client/web";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie, type Staff } from "@/lib/pos/auth";

export class AdminError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function checkAdminOrigin(request: NextRequest, limit: number) {
  const host = request.headers.get("host");
  const expected = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  const origin = request.headers.get("origin");
  if ((origin && origin !== expected) || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new AdminError("Origen no autorizado.", 403);
  }
  if (Number(request.headers.get("content-length")) > limit) throw new AdminError("Solicitud demasiado grande.", 413);
}

export async function checkAdmin(db: Pick<Client, "execute">, staff: Staff) {
  if (staff.role !== "admin" || !(await db.execute({
    sql: `SELECT 1 FROM staff_users s JOIN staff_organizations so ON so.staff_id=s.id
          JOIN organizations o ON o.id=so.organization_id AND o.active=1
          WHERE s.id=? AND COALESCE(s.job_role,s.role)='admin' AND s.active=1`,
    args: [staff.id],
  })).rows.length) throw new AdminError("Solo administración puede realizar esta operación.", 403);
}

export async function adminFrom(request: NextRequest) {
  const db = getDatabase();
  if (!db) throw new AdminError("Configura Turso Cloud para abrir administración.", 503);
  const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
  if (!staff) throw new AdminError("Inicia sesión como administración.", 401);
  await checkAdmin(db, staff);
  return { db, staff };
}

export function adminJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function adminFailure(error: unknown) {
  return error instanceof AdminError ? adminJson({ error: error.message }, error.status)
    : adminJson({ error: "No se pudo confirmar la operación. Vuelve a intentarlo." }, 503);
}

export async function adminWrite<T>(db: Client, staff: Staff, run: (tx: Transaction) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    let tx: Transaction | undefined;
    try {
      tx = await db.transaction("write");
      await checkAdmin(tx, staff);
      const result = await run(tx);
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
