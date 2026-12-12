import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { list, put } from "@vercel/blob";
import sharp from "sharp";
import { AdminError } from "./context";

export const maxPhotoBytes = 3 * 1024 * 1024;
const formats = new Map([["image/jpeg", "jpeg"], ["image/png", "png"], ["image/webp", "webp"]]);

export type ProductPhoto = { src: string; alt: string; width: number; height: number };

export async function preparePhoto(form: FormData): Promise<ProductPhoto | null> {
  const file = form.get("photo");
  const path = String(form.get("photoPath") ?? "").trim();
  const alt = String(form.get("photoAlt") ?? "").trim();
  const upload = file instanceof File && file.size > 0 ? file : null;
  if (!upload && !path) return null;
  if (!alt || alt.length > 180) throw new AdminError("Escribe un texto alternativo de hasta 180 caracteres.");
  if (upload && path) throw new AdminError("Elige una foto existente o sube un archivo.");
  if (upload) {
    if (!formats.has(upload.type) || upload.size > maxPhotoBytes) {
      throw new AdminError("Sube una imagen JPEG, PNG o WebP de hasta 3 MiB.");
    }
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) throw new AdminError("Blob todavía no está configurado. Puedes asociar una foto de la galería incluida.", 503);

    const image = sharp(Buffer.from(await upload.arrayBuffer()), { limitInputPixels: 16_000_000, failOn: "warning" });
    const metadata = await image.metadata().catch(() => null);
    if (metadata?.format !== formats.get(upload.type) || (metadata?.pages ?? 1) > 1) {
      throw new AdminError("El archivo no es una imagen estática válida.");
    }
    const converted = await image.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer({ resolveWithObject: true }).catch(() => null);
    if (!converted) throw new AdminError("No se pudo leer la imagen.");
    const pathname = "catalogo/" + createHash("sha256").update(converted.data).digest("hex") + ".webp";
    const existing = async () => (await list({ token, prefix: pathname, limit: 10 })).blobs
      .find((blob) => blob.pathname === pathname);
    let url = (await existing())?.url;
    if (!url) {
      try {
        const blob = await put(pathname, converted.data, { access: "public", token, addRandomSuffix: false, contentType: "image/webp" });
        url = blob.url;
      } catch (error) {
        url = (await existing())?.url;
        if (!url) throw error;
      }
    }
    return { src: url, alt, width: converted.info.width, height: converted.info.height };
  }

  if (!/^\/images\/catalog\/[a-z0-9-]+\.webp$/.test(path)) {
    throw new AdminError("Elige una fotografía incluida en la galería del catálogo.");
  }
  const bytes = await readFile(join(process.cwd(), "public", path.slice(1))).catch(() => null);
  if (!bytes) throw new AdminError("La fotografía elegida no está disponible.");
  const { width, height } = await sharp(bytes).metadata();
  if (!width || !height) throw new AdminError("La fotografía elegida no es válida.");
  return { src: path, alt, width, height };
}
