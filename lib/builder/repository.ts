import "server-only";
import { getDatabase } from "@/lib/db/client";
import { type BuilderOption } from "./model";

export type RecipeOption = BuilderOption & { recipeId: string };

export async function getBuilderOptions(): Promise<RecipeOption[]> {
  const database = getDatabase();
  if (!database) return [];

  const result = await database.execute(`
    SELECT id, kind, name, price_cents, recipe_id, is_demo
    FROM builder_options AS o
    WHERE o.active = 1 AND EXISTS (SELECT 1 FROM recipe_items ri WHERE ri.recipe_id = o.recipe_id)
    ORDER BY o.sort_order, o.name, o.id
  `);

  return result.rows.map((row) => ({
    id: String(row.id),
    kind: row.kind as BuilderOption["kind"],
    name: String(row.name),
    priceInCents: Number(row.price_cents),
    recipeId: String(row.recipe_id),
    demo: row.is_demo === 1,
  }));
}
