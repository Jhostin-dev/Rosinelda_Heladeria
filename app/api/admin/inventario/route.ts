import { NextRequest } from "next/server";
import { adminFailure, adminFrom, adminJson, checkAdminOrigin, AdminError } from "@/lib/admin/context";
import { updateInventory } from "@/lib/admin/inventory";

export async function POST(request: NextRequest) {
  try {
    checkAdminOrigin(request, 8192);
    const { db, staff } = await adminFrom(request);
    const form = await request.formData().catch(() => null);
    if (!form) throw new AdminError("Formulario inválido.");
    await updateInventory(db, staff, form);
    return adminJson({ ok: true });
  } catch (error) {
    return adminFailure(error);
  }
}
