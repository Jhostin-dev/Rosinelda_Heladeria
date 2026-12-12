"use client";

import { useMemo, useState } from "react";
import { IceCreamCone } from "lucide-react";
import type { CatalogCategory, CatalogProduct } from "@/lib/catalog";
import { ProductCard } from "./product-card";
import { ShopNotice } from "./notice";

export function CatalogBrowser({
  products,
  categories,
  initialCategory = "all",
}: {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  initialCategory?: string;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === "all") return products;
    return products.filter((product) => product.categoryId === selectedCategory);
  }, [products, selectedCategory]);

  const activeCategoryName = categories.find((c) => c.id === selectedCategory)?.name;

  return (
    <div className="catalog-browser">
      <p className="sr-only" role="status">{filteredProducts.length} productos visibles</p>
      {categories.length > 0 && (
        <div className="category-filters" role="group" aria-label="Filtrar por categoría">
          <button
            type="button"
            className={selectedCategory === "all" ? "filter-pill is-active" : "filter-pill"}
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
          >
            Todos <span>({products.length})</span>
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={selectedCategory === category.id ? "filter-pill is-active" : "filter-pill"}
              aria-pressed={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
            >
              {category.name} <span>({products.filter((p) => p.categoryId === category.id).length})</span>
            </button>
          ))}
        </div>
      )}

      {filteredProducts.length > 0 ? (
        <div className="product-grid">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <ShopNotice title={`Sin productos en ${activeCategoryName ?? "esta categoría"}`}>
          <p>
            Aún no hay helados publicados en esta categoría. Selecciona &ldquo;Todos&rdquo; para ver la carta disponible.
          </p>
          <button
            type="button"
            className="button button-outline"
            style={{ marginTop: "0.75rem" }}
            onClick={() => setSelectedCategory("all")}
          >
            <IceCreamCone size={16} aria-hidden /> Ver todos los productos
          </button>
        </ShopNotice>
      )}
    </div>
  );
}
