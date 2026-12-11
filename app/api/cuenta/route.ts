import { NextRequest, NextResponse } from "next/server";
import {
  CustomerError,
  createAccount,
  customerCookie,
  customerSessionSeconds,
  login,
  logout,
  readSession,
} from "@/lib/customers/auth";
import { getDatabase } from "@/lib/db/client";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failed(error: unknown) {
  if (error instanceof CustomerError) return json({ error: error.message }, error.status);
  return json({ error: "La cuenta no está disponible. Intenta nuevamente." }, 503);
}

function secure(request: NextRequest) {
  return request.nextUrl.protocol === "https:" || process.env.VERCEL === "1";
}

function cookieOptions(request: NextRequest) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: secure(request),
    path: "/",
    maxAge: customerSessionSeconds,
  };
}

function clientIp(request: NextRequest) {
  const value = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "";
  return value.length <= 64 ? value : "";
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    if (!db) return json({ customer: null });
    const customer = await readSession(db, request.cookies.get(customerCookie)?.value);
    return json({ customer });
  } catch {
    return json({ error: "La cuenta no está disponible. Intenta nuevamente." }, 503);
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const expectedOrigin = host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin;
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Formato de solicitud inválido." }, 415);
  }
  if (Number(request.headers.get("content-length")) > 4096) {
    return json({ error: "Solicitud demasiado grande." }, 413);
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) return json({ error: "Solicitud inválida." }, 400);
    const input = body as Record<string, unknown>;

    if (input.action === "logout") {
      const db = getDatabase();
      if (db) await logout(db, request.cookies.get(customerCookie)?.value);
      const response = json({ ok: true });
      response.cookies.set(customerCookie, "", { httpOnly: true, sameSite: "lax", secure: secure(request), path: "/", maxAge: 0 });
      return response;
    }

    const db = getDatabase();
    if (!db) throw new CustomerError("Configura Turso Cloud para usar las cuentas del club.", 503);

    if (input.action === "register") {
      if (typeof input.name !== "string" || typeof input.email !== "string" || typeof input.password !== "string") {
        return json({ error: "Revisa tu nombre, correo y contraseña." }, 400);
      }
      const result = await createAccount(db, {
        name: input.name, email: input.email, password: input.password,
        ip: clientIp(request) || undefined,
      });
      const response = json({ ok: true, customer: result.customer });
      response.cookies.set(customerCookie, result.token, cookieOptions(request));
      return response;
    }

    if (input.action === "login") {
      if (typeof input.email !== "string" || typeof input.password !== "string") {
        return json({ error: "Escribe tu correo y contraseña." }, 400);
      }
      const result = await login(db, {
        email: input.email,
        password: input.password,
        ip: clientIp(request) || undefined,
      });
      const response = json({ ok: true, customer: result.customer });
      response.cookies.set(customerCookie, result.token, cookieOptions(request));
      return response;
    }

    return json({ error: "Solicitud inválida." }, 400);
  } catch (error) {
    return failed(error);
  }
}
