import "server-only";
import type { Row } from "@tursodatabase/serverless/compat";
import { getDatabase } from "@/lib/db/client";

export type CatalogProduct = {
  id: string;
  name: string;
  description: string;
  category: string;
  priceInCents: number;
  demo: boolean;
  image: { src: string; alt: string; width: number; height: number } | null;
};

const productQuery = `
  SELECT p.id, p.name, p.description, p.price_cents, p.is_demo, c.name AS category,
         i.src, i.alt, i.width, i.height
  FROM products p
  JOIN categories c ON c.id = p.category_id AND c.active = 1
  LEFT JOIN product_images i ON i.product_id = p.id
  WHERE p.active = 1`;

function isPublicImage(src: string) {
  if (/^\/images\/[\w./-]+$/.test(src) && !src.includes("..")) return true;

  try {
    const url = new URL(src);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && !url.search && url.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

function readProduct(row: Row): CatalogProduct {
  const src = String(row.src ?? "");
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    priceInCents: Number(row.price_cents),
    demo: row.is_demo === 1,
    category: String(row.category),
    image: isPublicImage(src) ? {
      src,
      alt: String(row.alt),
      width: Number(row.width),
      height: Number(row.height),
    } : null,
  };
}

export async function getProducts(featured = false): Promise<CatalogProduct[]> {
  const database = getDatabase();
  if (!database) return [];

  const result = await database.execute({
    sql: productQuery + " AND (? = 0 OR p.featured = 1) ORDER BY c.name, p.name, p.id",
    args: [Number(featured)],
  });
  return result.rows.map(readProduct);
}

export async function getProduct(id: string): Promise<CatalogProduct | null> {
  const database = getDatabase();
  if (!database) return null;

  const result = await database.execute({ sql: productQuery + " AND p.id = ?", args: [id] });
  return result.rows.length ? readProduct(result.rows[0]) : null;
}
