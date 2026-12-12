import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { AdminForm } from "@/components/staff/admin-form";
import { CategoryManager } from "@/components/staff/category-manager";
import { checkAdmin } from "@/lib/admin/context";
import { getDatabase } from "@/lib/db/client";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/pos/session";
import "../../caja/pos.css";

export default async function AdminProducts({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const staff = await requireAdmin();
  const db = getDatabase();
  if (!db) throw new Error("Configura Turso para editar el catálogo.");
  await checkAdmin(db, staff);
  const { id } = await searchParams;
  const [products, categories, ingredients, selected, recipe, history, categoryList] = await db.batch([
    "SELECT id,name,active,purchasable,price_cents FROM products ORDER BY name,id",
    "SELECT id,name FROM categories WHERE active=1 ORDER BY name",
    "SELECT id,name,unit FROM ingredients ORDER BY name",
    { sql: `SELECT p.*,i.src,i.alt,i.width,i.height FROM products p
      LEFT JOIN product_images i ON i.product_id=p.id WHERE p.id=?`, args: [id ?? ""] },
    { sql: `SELECT ri.ingredient_id,ri.quantity FROM recipe_items ri JOIN recipes r ON r.id=ri.recipe_id
      WHERE r.product_id=?`, args: [id ?? ""] },
    { sql: `SELECT revision,staff_id,created_at,snapshot FROM admin_product_changes
      WHERE product_id=? ORDER BY revision DESC LIMIT 20`, args: [id ?? ""] },
    "SELECT id,name,active FROM categories ORDER BY name",
  ], "read");
  const [product] = selected.rows;
  if (id && !product) notFound();
  const revision = Number(history.rows[0]?.revision ?? 0);
  const assets = (await readdir(join(process.cwd(), "public/images/catalog")).catch(() => []))
    .filter((name) => /^[a-z0-9-]+\.webp$/.test(name)).sort();
  const uploadEnabled = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());

  return <main id="contenido" tabIndex={-1} className="shell section pos-page staff-inventory">
    <h1 className="staff-page-title">Productos</h1>
    <div className="admin-product-grid">
      <section className="pos-card" aria-labelledby="product-list">
        <h2 id="product-list">Catálogo</h2>
        <Link className="button button-outline" href="/admin/productos">Nuevo producto</Link>
        <ul className="admin-product-list" tabIndex={0} aria-label="Productos disponibles para editar">{products.rows.map((row) => <li key={String(row.id)}>
          <Link className="text-link" href={{ pathname: "/admin/productos", query: { id: String(row.id) } }}
            aria-current={row.id === id ? "page" : undefined}>{String(row.name)}</Link>
          <span>{row.active ? row.purchasable ? formatPrice(Number(row.price_cents)) : "Sin venta" : "Inactivo"}</span>
        </li>)}</ul>
      </section>
      <section className="pos-card" aria-labelledby="product-edit">
        <h2 id="product-edit">{product ? "Editar producto" : "Crear producto"}</h2>
        <AdminForm key={(id ?? "new") + ":" + revision} endpoint="productos" submit="Guardar producto">
          <input type="hidden" name="id" value={id ?? ""} />
          <input type="hidden" name="revision" value={revision} />
          <label>Nombre<input name="name" defaultValue={String(product?.name ?? "")} minLength={2} maxLength={100} required /></label>
          <label>Descripción<textarea name="description" defaultValue={String(product?.description ?? "")} minLength={2} maxLength={1000} required /></label>
          <label>Categoría<select name="category" defaultValue={String(product?.category_id ?? "")} required>
            <option value="" disabled>Elige una categoría</option>
            {categories.rows.map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.name)}</option>)}
          </select></label>
          <label>Precio en centavos<input name="price" type="number" min={0} max={1000000} step={1} defaultValue={Number(product?.price_cents ?? 0)} required /></label>
          <label className="admin-check"><input name="active" type="checkbox" defaultChecked={product?.active === 1} /> Activo</label>
          <label className="admin-check"><input name="purchasable" type="checkbox" defaultChecked={product?.purchasable === 1} /> Comprable</label>

          <h3>Fotografía principal</h3>
          {product?.src && <Image className="admin-photo" src={String(product.src)} alt={String(product.alt)}
            width={Number(product.width)} height={Number(product.height)} unoptimized />}
          <label>Foto incluida<select name="photoPath" defaultValue="">
            <option value="">Conservar la foto actual</option>
            {assets.map((name) => <option key={name} value={"/images/catalog/" + name}>{name}</option>)}
          </select></label>
          {uploadEnabled ? <label>Subir fotografía<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
            : <p>La galería incluida está disponible. La carga de archivos requiere Vercel Blob.</p>}
          <label>Texto alternativo para la foto nueva<input name="photoAlt" maxLength={180} /></label>

          <h3>Receta por unidad vendida</h3>
          <div className="admin-inventory-grid">
            {ingredients.rows.map((row) => <label key={String(row.id)}>{String(row.name)} ({String(row.unit)})
              <input name={"ingredient:" + row.id} type="number" min={1} max={100000} step={1}
                defaultValue={Number(recipe.rows.find((item) => item.ingredient_id === row.id)?.quantity) || undefined} />
            </label>)}
          </div>
        </AdminForm>
      </section>
    </div>
    <CategoryManager categories={categoryList.rows.map((row) => ({
      id: String(row.id), name: String(row.name), active: Number(row.active) === 1,
    }))} />
    {product && <section className="pos-card">
      <h2>Historial de modificaciones</h2>
      {history.rows.length ? history.rows.map((row) => {
        const change = JSON.parse(String(row.snapshot));
        return <details key={String(row.revision)} className="admin-history">
          <summary>{String(row.created_at)} UTC · {String(row.staff_id)} · {formatPrice(change.price)}</summary>
          <p>{change.name} · {change.active ? "Activo" : "Inactivo"} · {change.purchasable ? "Comprable" : "Sin venta"}</p>
          <p>{change.description}</p>
          <p>Categoría: {categories.rows.find((item) => item.id === change.category)?.name ?? change.category}</p>
          {change.image && <a className="text-link" href={change.image.src}>Foto asociada</a>}
          <ul>{change.recipe.map(([ingredient, quantity]: [string, number]) => {
            const item = ingredients.rows.find((row) => row.id === ingredient);
            return <li key={ingredient}>{String(item?.name ?? ingredient)} · {quantity} {String(item?.unit ?? "")}</li>;
          })}</ul>
        </details>;
      }) : <p>Todavía no hay modificaciones registradas desde administración.</p>}
    </section>}
  </main>;
}
