import { NextRequest, NextResponse } from "next/server";
import { validBranchIdentifier } from "@/lib/branches/model";
import { getDatabase } from "@/lib/db/client";
import { createExpense, ExpenseError, listExpenses, voidExpense } from "@/lib/finance/expenses";
import { authenticate, posCookie } from "@/lib/pos/auth";
import { validKey } from "@/lib/pos/model";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof ExpenseError) return json({ error: error.message }, error.status);
  return json({ error: "Los gastos no están disponibles. Intenta nuevamente." }, 503);
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}

async function staffFrom(request: NextRequest) {
  const db = getDatabase();
  if (!db) throw new ExpenseError("Configura Turso Cloud para consultar gastos.", 503);
  const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
  if (!staff) throw new ExpenseError("Inicia sesión como administración.", 401);
  if (staff.role !== "admin") throw new ExpenseError("Solo administración puede gestionar gastos.", 403);
  return { db, staff };
}

export async function GET(request: NextRequest) {
  try {
    const { db, staff } = await staffFrom(request);
    const today = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const from = request.nextUrl.searchParams.get("from") ?? today.slice(0, 8) + "01";
    const to = request.nextUrl.searchParams.get("to") ?? today;
    const branchId = request.nextUrl.searchParams.get("branchId") ?? undefined;
    if (!validDate(from) || !validDate(to)) return json({ error: "Rango de fechas inválido." }, 400);
    if (branchId && !validBranchIdentifier(branchId)) return json({ error: "Sucursal inválida." }, 400);
    return json({ expenses: await listExpenses(db, staff, { from, to, branchId }) });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const allowed = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== allowed) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) return json({ error: "Solicitud demasiado grande." }, 413);

  try {
    const { db, staff } = await staffFrom(request);
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;

    if (input.action === "create") {
      if (!validKey(input.key) || !validBranchIdentifier(input.branchId)
        || typeof input.category !== "string" || typeof input.description !== "string"
        || typeof input.amount !== "number" || !Number.isInteger(input.amount)
        || (input.method !== "cash" && input.method !== "card" && input.method !== "transfer")
        || typeof input.date !== "string" || !validDate(input.date)
        || (input.note !== undefined && typeof input.note !== "string")) {
        return json({ error: "Revisa la sucursal, categoría, descripción, importe y fecha." }, 400);
      }
      const expense = await createExpense(db, staff, {
        key: input.key, branchId: input.branchId, category: input.category,
        description: input.description, amount: input.amount, method: input.method,
        date: input.date, note: input.note as string | undefined,
      });
      return json({ ok: true, expense });
    }

    if (input.action === "void") {
      if (!validKey(input.id) || !validKey(input.key) || typeof input.reason !== "string") {
        return json({ error: "Revisa el gasto y el motivo." }, 400);
      }
      const expense = await voidExpense(db, staff, { id: input.id, key: input.key, reason: input.reason });
      return json({ ok: true, expense });
    }

    return json({ error: "Solicitud inválida." }, 400);
  } catch (error) {
    return failed(error);
  }
}
