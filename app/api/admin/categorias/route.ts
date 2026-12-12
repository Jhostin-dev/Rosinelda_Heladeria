import { NextRequest } from "next/server";
import { adminFailure, adminFrom, adminJson, checkAdminOrigin, AdminError } from "@/lib/admin/context";
import { updateCategory } from "@/lib/admin/categories";

export async function POST(request: NextRequest) {
  try {
    checkAdminOrigin(request, 4096);
    const { db, staff } = await adminFrom(request);
    const form = await request.formData().catch(() => null);
    if (!form) throw new AdminError("Formulario inválido.");
    const id = await updateCategory(db, staff, form);
    return adminJson({ ok: true, id });
  } catch (error) {
    return adminFailure(error);
  }
}
