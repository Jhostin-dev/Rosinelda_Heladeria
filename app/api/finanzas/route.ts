import { NextRequest, NextResponse } from "next/server";
import { validBranchIdentifier } from "@/lib/branches/model";
import { getDatabase } from "@/lib/db/client";
import { ExpenseError } from "@/lib/finance/expenses";
import { currentPeriod } from "@/lib/finance/period";
import { FinanceError, getFinanceReport } from "@/lib/finance/repository";
import { authenticate, posCookie } from "@/lib/pos/auth";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof FinanceError || error instanceof ExpenseError) {
    return json({ error: error.message }, error.status);
  }
  return json({ error: "El dashboard financiero no está disponible. Intenta nuevamente." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ error: "Configura Turso Cloud para consultar finanzas." }, 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Inicia sesión como administración." }, 401);
    if (staff.role !== "admin") return json({ error: "Solo administración puede consultar finanzas." }, 403);

    const defaults = currentPeriod();
    const from = request.nextUrl.searchParams.get("from") ?? defaults.from;
    const to = request.nextUrl.searchParams.get("to") ?? defaults.to;
    const branchId = request.nextUrl.searchParams.get("branchId") ?? undefined;
    if (branchId && !validBranchIdentifier(branchId)) return json({ error: "Sucursal inválida." }, 400);
    return json(await getFinanceReport(db, staff, { from, to, branchId }));
  } catch (error) {
    return failed(error);
  }
}
