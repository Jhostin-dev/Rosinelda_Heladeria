import type { Metadata } from "next";
import { Suspense } from "react";
import { FeaturedCatalog } from "@/components/featured-catalog";

export const metadata: Metadata = { title: "Nuestros helados | La Rosinelda" };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ categoria?: string }> }) {
  const { categoria } = await searchParams;
  return <main id="contenido" tabIndex={-1} className="shell section shop-page">
    <header className="shop-intro">
      <h1>Nuestros helados</h1>
      <p className="intro">Explora la carta de La Rosinelda.</p>
    </header>
    <Suspense fallback={<p className="catalog-status" role="status">Cargando helados…</p>}>
      <FeaturedCatalog featured={false} initialCategory={categoria} />
    </Suspense>
  </main>;
}
