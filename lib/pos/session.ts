import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "./auth";
import type { StaffRole } from "./model";

export async function currentStaff() {
  const store = await cookies();
  const db = getDatabase();
  if (!db) return null;
  return authenticate(db, store.get(posCookie)?.value);
}

function loginPath(next: string) {
  return "/iniciar-sesion?next=" + encodeURIComponent(next);
}

export async function requireStaffPage(next = "/caja") {
  const staff = await currentStaff();
  if (!staff) redirect(loginPath(next));
  return staff;
}

export async function requireStaff() {
  const staff = await currentStaff();
  if (!staff) redirect("/caja");
  return staff;
}

export async function requireCashier(next = "/caja") {
  const staff = await requireStaffPage(next);
  if (staff.role === "kitchen") redirect("/caja/cocina");
  return staff as { id: string; role: Exclude<StaffRole, "kitchen"> };
}

export async function requireAdmin(next = "/admin") {
  const staff = await requireStaffPage(next);
  if (staff.role !== "admin") redirect(staff.role === "kitchen" ? "/caja/cocina" : "/caja");
  return staff as { id: string; role: "admin" };
}
