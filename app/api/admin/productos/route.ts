import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminFailure, adminFrom, adminJson, checkAdminOrigin, AdminError } from "@/lib/admin/context";
import { parseProduct, saveProduct } from "@/lib/admin/catalog";
import { maxPhotoBytes, preparePhoto } from "@/lib/admin/photos";

export async function POST(request: NextRequest) {
  try {
    checkAdminOrigin(request, maxPhotoBytes + 64 * 1024);
    const { db, staff } = await adminFrom(request);
    const form = await request.formData().catch(() => null);
    if (!form) throw new AdminError("Formulario inválido.");
    const input = parseProduct(form);
    const id = await saveProduct(db, staff, input, await preparePhoto(form));
    revalidatePath("/");
    revalidatePath("/catalogo");
    revalidatePath("/catalogo/" + id);
    return adminJson({ id });
  } catch (error) {
    return adminFailure(error);
  }
}
