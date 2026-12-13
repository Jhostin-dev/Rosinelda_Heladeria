import { NextRequest, NextResponse } from "next/server";
import { validBranchIdentifier } from "@/lib/branches/model";
import { canUseBranch, listBranches } from "@/lib/branches/repository";
import { identityDigest } from "@/lib/customers/identity";
import { validMembershipCode } from "@/lib/customers/model";
import { findMemberForPos } from "@/lib/customers/repository";
import { getDatabase } from "@/lib/db/client";
import { demoAccess, demoStaffCredentials } from "@/lib/auth/demo";
import { authenticate, codeLoginEnabled, login, logout, posCookie, sessionSeconds } from "@/lib/pos/auth";
import { loginStaffWithPassword } from "@/lib/pos/accounts";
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
    if (staff.role === "kitchen") return json({ error: "La cocina no accede al punto de venta." }, 403);
    const branchId = request.nextUrl.searchParams.get("branchId")
      ?? request.nextUrl.searchParams.get("branch_id")
      ?? undefined;
    if (branchId !== undefined && !validBranchIdentifier(branchId)) {
      return json({ error: "No tienes acceso a esta sucursal." }, 403);
    }

    const memberCode = request.nextUrl.searchParams.get("cliente");
    if (memberCode !== null) {
      const scope = branchId ?? (await listBranches(db, staff))?.branches.find((branch) => branch.active)?.id;
      if (!scope || !await canUseBranch(db, staff, scope)) return json({ error: "Sucursal no autorizada." }, 403);
      if (!validMembershipCode(memberCode)) return json({ error: "Código de membresía inválido." }, 400);
      const member = await findMemberForPos(db, memberCode);
      return member ? json({ member }) : json({ error: "No se encontró un cliente del club con ese código." }, 404);
    }

    const id = request.nextUrl.searchParams.get("factura");
    const number = request.nextUrl.searchParams.get("numero");
    if (number !== null) {
      const match = /^([\w-]{1,24})-(\d{1,12})$/.exec(number.toUpperCase());
      const invoiceId = match ? await findInvoice(db, match[1], Number(match[2])) : null;
      const invoice = invoiceId ? await readInvoice(db, invoiceId) : null;
      if (!invoice) return json({ error: "No se encontró la factura." }, 404);
      if (!await canUseBranch(db, staff, invoice.branchId)) return json({ error: "No tienes acceso a la sucursal de la factura." }, 403);
      return json({ invoiceId });
    }
    if (id !== null) {
      const invoice = validKey(id) ? await readInvoice(db, id) : null;
      if (!invoice) return json({ error: "No se encontró la factura." }, 404);
      if (!await canUseBranch(db, staff, invoice.branchId)) return json({ error: "No tienes acceso a la sucursal de la factura." }, 403);
      return json({ invoice, role: staff.role });
    }
    return json(await readPos(db, staff, branchId));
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
      const db = getDatabase();
      if (db) await logout(db, request.cookies.get(posCookie)?.value);
      const response = json({ ok: true });
      response.cookies.set(posCookie, "", { maxAge: 0, path: "/", httpOnly: true, sameSite: "strict", secure });
      return response;
    }

    const db = getDatabase();
    if (!db) throw new SaleError("Configura Turso Cloud para abrir la caja.", 503);
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-real-ip") || undefined;
    if (input.action === "login" && typeof input.code === "string" && input.code.length <= 200) {
      if (!codeLoginEnabled()) {
        return json({ error: "El acceso por código está desactivado. Usa tu cuenta individual en /iniciar-sesion." }, 403);
      }
      const expectedRole = input.expectedRole === "admin" ? "admin"
        : input.expectedRole === "cashier" ? "cashier" : undefined;
      const result = await login(db, input.code, forwarded, expectedRole);
      if (result && "limited" in result) return json({ error: "Demasiados intentos. Espera unos minutos." }, 429);
      if (result && "denied" in result) {
        return json({ error: "Ese código pertenece a caja, no a administración. Usa el acceso de cajero.", role: result.role }, 403);
      }
      if (!result) return json({ error: "Código de acceso inválido." }, 401);
      const response = json({ ok: true, role: result.role });
      response.cookies.set(posCookie, result.token, { httpOnly: true, sameSite: "strict", secure, path: "/", maxAge: sessionSeconds });
      return response;
    }
    if (input.action === "demo-login" && (input.role === "cashier" || input.role === "admin" || input.role === "kitchen")) {
      const demo = await demoAccess(db);
      const enabled = input.role === "kitchen" ? demo.kitchen : demo.staff;
      if (!enabled) {
        return json({ error: "La demo del personal no está habilitada en este entorno." }, 403);
      }
      const credentials = demoStaffCredentials(input.role);
      if (!credentials) {
        return json({ error: "La cuenta demo del personal no está configurada en este entorno." }, 503);
      }
      const result = await loginStaffWithPassword(db, {
        identifier: credentials.email, password: credentials.password, ip: forwarded,
      });
      if (result.status === "limited") return json({ error: "Demasiados intentos. Espera unos minutos." }, 429);
      if (result.status !== "ok" || result.role !== input.role) {
        if (result.status === "ok") await logout(db, result.token);
        return json({ error: "La cuenta demo del personal no está disponible." }, 503);
      }
      const response = json({ ok: true, role: result.role });
      response.cookies.set(posCookie, result.token, { httpOnly: true, sameSite: "strict", secure, path: "/", maxAge: sessionSeconds });
      return response;
    }

    const staff = await authenticate(db, request.cookies.get(posCookie)?.value);
    if (!staff) return json({ error: "Abre una sesión de caja." }, 401);
    if (staff.role === "kitchen") return json({ error: "La cocina no realiza operaciones de caja." }, 403);
    if (input.action === "member-lookup") {
      if (typeof input.branchId !== "string" || !validBranchIdentifier(input.branchId)
        || !await canUseBranch(db, staff, input.branchId)) return json({ error: "Sucursal no autorizada." }, 403);
      const quota = await db.execute({
        sql: "INSERT INTO customer_identity_lookups(staff_id,branch_id) SELECT ?,? WHERE (SELECT COUNT(*) FROM customer_identity_lookups WHERE staff_id=? AND created_at>datetime('now','-10 minutes'))<20",
        args: [staff.id, input.branchId, staff.id],
      });
      if (!quota.rowsAffected) return json({ error: "Espera antes de repetir la búsqueda." }, 429);
      const digest = typeof input.identity === "string" ? identityDigest(input.identity) : null;
      const member = digest ? await findMemberForPos(db, digest, true)
        : typeof input.memberCode === "string" && validMembershipCode(input.memberCode)
          ? await findMemberForPos(db, input.memberCode) : null;
      if (!member) return json({ error: "No se encontró una membresía activa." }, 404);
      const { name, accountCode, stamps, freeRewards } = member;
      return json({ member: { name, accountCode, stamps, freeRewards, active: true } });
    }
    if (input.action === "checkout") {
      const requested = typeof input.branchId === "string" ? input.branchId
        : typeof input.branch_id === "string" ? input.branch_id : undefined;
      if (requested !== undefined && (!validBranchIdentifier(requested) || !await canUseBranch(db, staff, requested))) {
        return json({ error: "No tienes acceso a esta sucursal." }, 403);
      }
      const sale = parseCheckout(requested === undefined ? input : { ...input, branchId: requested });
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
