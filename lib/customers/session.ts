import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db/client";
import { customerCookie, readSession } from "./auth";

export async function currentCustomer() {
  const store = await cookies();
  const db = getDatabase();
  if (!db) return null;
  return readSession(db, store.get(customerCookie)?.value);
}

export async function requireCustomer() {
  const customer = await currentCustomer();
  if (!customer) redirect("/iniciar-sesion");
  return customer;
}
