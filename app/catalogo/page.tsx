import type { Metadata } from "next";
import { Suspense } from "react";
import { FeaturedCatalog } from "@/components/featured-catalog";
import { isDemoEnvironment } from "@/lib/demo-environment";

export const metadata: Metadata = { title: "Nuestros helados | La Rosinelda" };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ categoria?: string }> }) {
  const { categoria } = await searchParams;
  return <main id="contenido" tabIndex={-1} className="shell section shop-page">
    <header className="shop-intro">
      <h1>Nuestros helados</h1>
      <p className="intro">Explora la carta de La Rosinelda.</p>
      {isDemoEnvironment() && <p className="demo-label demo-environment">Entorno de demostración · La carta puede incluir productos de prueba.</p>}
    </header>
    <Suspense fallback={<p className="catalog-status" role="status">Cargando helados…</p>}>
      <FeaturedCatalog featured={false} initialCategory={categoria} />
    </Suspense>
  </main>;
}
