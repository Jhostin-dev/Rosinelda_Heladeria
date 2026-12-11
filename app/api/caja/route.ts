import { NextRequest, NextResponse } from "next/server";
import { legacyBranchId } from "@/lib/branches/model";
import { canUseLegacyPos } from "@/lib/branches/repository";
import { validMembershipCode } from "@/lib/customers/model";
import { findMemberForPos } from "@/lib/customers/repository";
import { getDatabase } from "@/lib/db/client";
import { authenticate, login, posCookie, sessionSeconds } from "@/lib/pos/auth";
import { parseCheckout, validKey } from "@/lib/pos/model";
import { findInvoice, readInvoice, readPos } from "@/lib/pos/read";
import { checkout, SaleError, voidInvoice } from "@/lib/pos/sales";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof SaleError) return json({ error: error.message }, error.status);
  return json({ error: "La caja no está disponible. Si estabas cobrando, reintenta la misma solicitud." }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) throw new SaleError("Configura Turso Cloud para abrir la caja.", 503);
    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    const requested = ["branchId", "branch_id"].flatMap((key) => request.nextUrl.searchParams.getAll(key));
    if (requested.some((id) => id !== legacyBranchId) || !await canUseLegacyPos(db, staff)) {
      return json({ error: "La caja actual solo está disponible para personal autorizado en Local 1." }, 403);
    }

    const memberCode = request.nextUrl.searchParams.get("cliente");
    if (memberCode !== null) {
      if (!validMembershipCode(memberCode)) return json({ error: "Código de membresía inválido." }, 400);
      const member = await findMemberForPos(db, memberCode);
      return member ? json({ member }) : json({ error: "No se encontró un cliente del club con ese código." }, 404);
    }

    const id = request.nextUrl.searchParams.get("factura");
    const number = request.nextUrl.searchParams.get("numero");
    if (number !== null) {
      const match = /^([\w-]{1,24})-(\d{1,12})$/.exec(number.toUpperCase());
      const invoiceId = match ? await findInvoice(db, match[1], Number(match[2])) : null;
      return invoiceId ? json({ invoiceId }) : json({ error: "No se encontró la factura." }, 404);
    }
    if (id !== null) {
      const invoice = validKey(id) ? await readInvoice(db, id) : null;
      return invoice ? json({ invoice, role: staff.role }) : json({ error: "No se encontró la factura." }, 404);
    }
    return json(await readPos(db, staff));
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
  if (Number(request.headers.get("content-length")) > 8192) return json({ error: "Solicitud demasiado grande." }, 413);

  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;
    const secure = request.nextUrl.protocol === "https:" || process.env.VERCEL === "1";
    if (input.action === "logout") {
      const response = json({ ok: true });
      response.cookies.set(posCookie, "", { maxAge: 0, path: "/", httpOnly: true, sameSite: "strict", secure });
      return response;
    }

    const db = getDatabase();
    if (!db) throw new SaleError("Configura Turso Cloud para abrir la caja.", 503);
    if (input.action === "login" && typeof input.code === "string" && input.code.length <= 200) {
      const token = await login(db, input.code);
      if (!token) return json({ error: "Código de caja inválido." }, 401);
      const response = json({ ok: true });
      response.cookies.set(posCookie, token, { httpOnly: true, sameSite: "strict", secure, path: "/", maxAge: sessionSeconds });
      return response;
    }

    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if ([input.branchId, input.branch_id].some((id) => id !== undefined && id !== legacyBranchId)
      || !await canUseLegacyPos(db, staff)) {
      return json({ error: "La caja actual solo está disponible para personal autorizado en Local 1." }, 403);
    }
    if (input.action === "checkout") {
      const sale = parseCheckout(input);
      return sale ? json(await checkout(db, staff, sale)) : json({ error: "Revisa los productos, importes y datos de pago." }, 400);
    }
    if (input.action === "void" && validKey(input.key) && validKey(input.invoiceId) && typeof input.reason === "string") {
      const reason = input.reason.trim();
      if (reason.length < 3 || reason.length > 200) return json({ error: "Escribe un motivo de 3 a 200 caracteres." }, 400);
      await voidInvoice(db, staff, input.invoiceId, input.key, reason);
      return json({ ok: true });
    }
    return json({ error: "Solicitud inválida." }, 400);
  } catch (error) {
    return failed(error);
  }
}
