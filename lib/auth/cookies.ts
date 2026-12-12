import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { customerCookie, customerSessionSeconds } from "@/lib/customers/auth";
import { posCookie, sessionSeconds } from "@/lib/pos/auth";

export function secureRequest(request: NextRequest) {
  return request.nextUrl.protocol === "https:" || process.env.VERCEL === "1";
}

export function requestIp(request: NextRequest) {
  const value = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "";
  return value.length <= 64 ? value : "";
}

export function setCustomerSession(response: NextResponse, request: NextRequest, token: string) {
  response.cookies.set(customerCookie, token, {
    httpOnly: true, sameSite: "lax", secure: secureRequest(request), path: "/", maxAge: customerSessionSeconds,
  });
}

export function setStaffSession(response: NextResponse, request: NextRequest, token: string) {
  response.cookies.set(posCookie, token, {
    httpOnly: true, sameSite: "strict", secure: secureRequest(request), path: "/", maxAge: sessionSeconds,
  });
}

export function clearCustomerSession(response: NextResponse, request: NextRequest) {
  response.cookies.set(customerCookie, "", {
    httpOnly: true, sameSite: "lax", secure: secureRequest(request), path: "/", maxAge: 0,
  });
}

export function clearStaffSession(response: NextResponse, request: NextRequest) {
  response.cookies.set(posCookie, "", {
    httpOnly: true, sameSite: "strict", secure: secureRequest(request), path: "/", maxAge: 0,
  });
}
