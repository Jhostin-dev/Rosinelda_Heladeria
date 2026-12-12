import { connection } from "next/server";
import { getCategories, getProducts } from "@/lib/catalog";
import { CatalogBrowser } from "./shop/catalog-browser";
import { ShopNotice } from "./shop/notice";

export async function FeaturedCatalog({ featured = true, initialCategory }: { featured?: boolean; initialCategory?: string }) {
  await connection();

  const [products, categories] = await Promise.all([
    getProducts(featured).catch(() => {
      console.error("No se pudieron leer los productos publicados.");
      return null;
    }),
    getCategories().catch(() => []),
  ]);

  if (!products) {
    return (
      <ShopNotice title="No pudimos cargar los helados">
        Vuelve a intentarlo en unos minutos.
      </ShopNotice>
    );
  }

  if (!products.length) {
    return (
      <ShopNotice title="Aún no hay helados publicados">
        Cuando publiquemos la carta, podrás consultar aquí los sabores y precios.
      </ShopNotice>
    );
  }

  return <CatalogBrowser key={initialCategory ?? "all"} initialCategory={categories.some((category) => category.id === initialCategory) ? initialCategory : undefined} products={products} categories={featured ? categories.filter((category) => products.some((product) => product.categoryId === category.id)) : categories} />;
}
