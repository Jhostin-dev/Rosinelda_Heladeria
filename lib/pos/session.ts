import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db/client";
import { authenticate, posCookie } from "./auth";

export async function currentStaff() {
  const store = await cookies();
  const db = getDatabase();
  if (!db) return null;
  return authenticate(db, store.get(posCookie)?.value);
}

export async function requireStaff() {
  const staff = await currentStaff();
  if (!staff) redirect("/caja");
  return staff;
}

export async function requireAdmin() {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/caja");
  return staff;
}
