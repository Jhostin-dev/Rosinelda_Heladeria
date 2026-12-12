import "server-only";
import type { Row } from "@libsql/client/web";
import { getDatabase } from "@/lib/db/client";

export type CatalogProduct = {
  id: string;
  name: string;
  description: string;
  category: string;
  categoryId: string;
  priceInCents: number;
  featured: boolean;
  demo: boolean;
  purchasable: boolean;
  image: { src: string; alt: string; width: number; height: number } | null;
};

export type CatalogCategory = {
  id: string;
  name: string;
  productCount: number;
};

export type CatalogPromotion = {
  id: string;
  code: string;
  name: string;
  kind: "fixed" | "percent";
  fixedCents: number | null;
  discountBps: number | null;
  startsAt: string;
  endsAt: string;
};

const productQuery = `
  SELECT p.id, p.name, p.description, p.price_cents, p.featured, p.is_demo,
         p.purchasable,
         c.id AS category_id, c.name AS category,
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
    featured: row.featured === 1,
    demo: row.is_demo === 1,
    purchasable: row.purchasable === 1 && Number(row.price_cents) > 0,
    category: String(row.category),
    categoryId: String(row.category_id),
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
    sql: productQuery + " AND p.is_demo = 0 AND (? = 0 OR p.featured = 1) ORDER BY p.featured DESC, c.name, p.name, p.id",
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

export async function getCategories(): Promise<CatalogCategory[]> {
  const database = getDatabase();
  if (!database) return [];

  const result = await database.execute({
    sql: `
      SELECT c.id, c.name, COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.active = 1 AND p.is_demo = 0
      WHERE c.active = 1 AND c.id NOT LIKE 'demo-%'
      GROUP BY c.id, c.name
      ORDER BY c.name
    `,
    args: [],
  });

  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    productCount: Number(row.product_count ?? 0),
  }));
}

export async function getActivePromotions(): Promise<CatalogPromotion[]> {
  const database = getDatabase();
  if (!database) return [];

  const result = await database.execute({
    sql: `
      SELECT id, code, name, kind, fixed_cents, discount_bps, starts_at, ends_at
      FROM promotions
      WHERE active = 1
        AND starts_at <= CURRENT_TIMESTAMP
        AND ends_at >= CURRENT_TIMESTAMP
      ORDER BY ends_at ASC
    `,
    args: [],
  });

  return result.rows.map((row) => ({
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    kind: row.kind === "percent" ? "percent" : "fixed",
    fixedCents: row.fixed_cents === null ? null : Number(row.fixed_cents),
    discountBps: row.discount_bps === null ? null : Number(row.discount_bps),
    startsAt: String(row.starts_at),
    endsAt: String(row.ends_at),
  }));
}
