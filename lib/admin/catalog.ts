import "server-only";
import { isDemoEnvironment } from "@/lib/demo-environment";
import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client/web";
import type { Staff } from "@/lib/pos/auth";
import { AdminError, adminWrite } from "./context";
import type { ProductPhoto } from "./photos";

export function integerField(value: unknown, min: number, max: number) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

export function parseProduct(form: FormData) {
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const category = String(form.get("category") ?? "");
  const price = integerField(form.get("price"), 0, 1_000_000);
  const revision = integerField(form.get("revision"), 0, Number.MAX_SAFE_INTEGER);
  const active = form.get("active") === "on";
  const purchasable = form.get("purchasable") === "on";
  if ((id && !/^[\w-]{1,64}$/.test(id)) || !/^[\w-]{1,64}$/.test(category)
    || name.length < 2 || name.length > 100 || description.length < 2 || description.length > 1000
    || price === null || revision === null) throw new AdminError("Revisa el nombre, descripción, categoría y precio en centavos.");
  const recipe = new Map<string, number>();
  for (const [key, value] of form) {
    if (!key.startsWith("ingredient:") || value === "") continue;
    const ingredient = key.slice(11);
    const amount = integerField(value, 1, 100_000);
    if (!/^[\w-]{1,64}$/.test(ingredient) || amount === null || recipe.has(ingredient)) {
      throw new AdminError("Usa cantidades enteras positivas y un renglón por ingrediente.");
    }
    recipe.set(ingredient, amount);
  }
  if (recipe.size > 100 || (purchasable && (!recipe.size || price === 0))) {
    throw new AdminError("Para habilitar la compra, define un precio positivo y una receta válida.");
  }
  return { id, name, description, category, price, revision, active, purchasable, recipe, prepare: form.get("prepare") === "on" };
}

export async function saveProduct(db: Client, staff: Staff, input: ReturnType<typeof parseProduct>, photo: ProductPhoto | null) {
  const id = input.id || randomUUID();
  return adminWrite(db, staff, async (tx) => {
    const [existing] = (await tx.execute({ sql: "SELECT price_cents FROM products WHERE id=?", args: [id] })).rows;
    if (input.id && !existing) throw new AdminError("El producto ya no está disponible.", 404);
    const [last] = (await tx.execute({
      sql: "SELECT COALESCE(MAX(revision),0) AS revision FROM admin_product_changes WHERE product_id=?", args: [id],
    })).rows;
    if (Number(last.revision) !== input.revision) throw new AdminError("El producto cambió. Recarga antes de guardar.", 409);
    if (!(await tx.execute({ sql: "SELECT 1 FROM categories WHERE id=? AND active=1", args: [input.category] })).rows.length) {
      throw new AdminError("Elige una categoría activa.");
    }
    if (input.recipe.size) {
      const ids = [...input.recipe.keys()];
      const found = await tx.execute({ sql: "SELECT id FROM ingredients WHERE id IN (" + ids.map(() => "?").join(",") + ")", args: ids });
      if (found.rows.length !== ids.length) throw new AdminError("La receta contiene ingredientes desconocidos.");
    }
    await tx.execute({
      sql: `INSERT INTO products(id,category_id,name,description,price_cents,active,purchasable,requires_preparation,is_demo)
        VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        category_id=excluded.category_id,name=excluded.name,description=excluded.description,
        price_cents=excluded.price_cents,active=excluded.active,purchasable=excluded.purchasable,
        requires_preparation=excluded.requires_preparation`,
      args: [id, input.category, input.name, input.description, input.price, Number(input.active), Number(input.purchasable),
        Number(input.prepare), Number(isDemoEnvironment())],
    });
    if (!existing || Number(existing.price_cents) !== input.price) {
      const [open] = (await tx.execute({
        sql: "SELECT valid_from FROM product_price_history WHERE product_id=? AND valid_until IS NULL", args: [id],
      })).rows;
      const now = new Date();
      const openAt = open ? Date.parse(String(open.valid_from).replace(" ", "T").replace(/Z?$/, "Z")) : NaN;
      const timestamp = new Date(Math.max(now.getTime(), Number.isFinite(openAt) ? openAt + 1000 : 0))
        .toISOString().replace(/\.\d{3}Z$/, "Z");
      if (open) await tx.execute({
        sql: "UPDATE product_price_history SET valid_until=? WHERE product_id=? AND valid_until IS NULL", args: [timestamp, id],
      });
      await tx.execute({
        sql: "INSERT INTO product_price_history(product_id,valid_from,price_cents) VALUES(?,?,?)", args: [id, timestamp, input.price],
      });
    }
    const [recipe] = (await tx.execute({
      sql: "SELECT id FROM recipes WHERE product_id=?", args: [id],
    })).rows;
    if (recipe || input.recipe.size) {
      const recipeId = recipe ? String(recipe.id) : randomUUID();
      if (!recipe) await tx.execute({
        sql: "INSERT INTO recipes(id,name,product_id) VALUES(?,?,?)", args: [recipeId, input.name, id],
      });
      await tx.execute({ sql: "DELETE FROM recipe_items WHERE recipe_id=?", args: [recipeId] });
      for (const [ingredient, amount] of input.recipe) await tx.execute({
        sql: "INSERT INTO recipe_items(recipe_id,ingredient_id,quantity) VALUES(?,?,?)", args: [recipeId, ingredient, amount],
      });
    }
    if (photo) await tx.execute({
      sql: `INSERT INTO product_images(product_id,src,alt,width,height) VALUES(?,?,?,?,?)
        ON CONFLICT(product_id) DO UPDATE SET src=excluded.src,alt=excluded.alt,width=excluded.width,height=excluded.height`,
      args: [id, photo.src, photo.alt, photo.width, photo.height],
    });
    const [currentPhoto] = (await tx.execute({
      sql: "SELECT src,alt FROM product_images WHERE product_id=?", args: [id],
    })).rows;
    const snapshot = { name: input.name, description: input.description, category: input.category, price: input.price,
      active: input.active, purchasable: input.purchasable, prepare: input.prepare, image: currentPhoto ?? null, recipe: [...input.recipe] };
    await tx.execute({
      sql: "INSERT INTO admin_product_changes(product_id,staff_id,snapshot) VALUES(?,?,?)",
      args: [id, staff.id, JSON.stringify(snapshot)],
    });
    return id;
  });
}
