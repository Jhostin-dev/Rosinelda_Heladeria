import "server-only";
import { notFound } from "next/navigation";
import { listBranches } from "@/lib/branches/repository";
import { getDatabase } from "@/lib/db/client";
import { requireCashier } from "./session";
import { readPos } from "./read";

export async function staffView(branchId?: string) {
  const staff = await requireCashier();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso Cloud para abrir caja.");
  const access = await listBranches(db, staff);
  const branches = access?.branches.filter((branch) => branch.active) ?? [];
  if (!branches.length || (branchId && !branches.some((branch) => branch.id === branchId))) notFound();
  return readPos(db, staff, branchId);
}
