import { NextRequest } from "next/server";
import { adminFailure, adminFrom, adminJson, checkAdminOrigin, AdminError } from "@/lib/admin/context";
import { createEmployee, updateEmployee } from "@/lib/admin/employees";

export async function POST(request: NextRequest) {
  try {
    checkAdminOrigin(request, 16384);
    const { db, staff } = await adminFrom(request);
    const form = await request.formData().catch(() => null);
    if (!form) throw new AdminError("Formulario inválido.");
    const action = form.get("action");
    if (action === "create") {
      const employee = await createEmployee(db, staff, form);
      return adminJson({ ok: true, employee });
    }
    const employee = await updateEmployee(db, staff, form);
    return adminJson({ ok: true, employee });
  } catch (error) {
    return adminFailure(error);
  }
}
