import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Builder } from "@/components/shop/builder";
import { ShopNotice } from "@/components/shop/notice";
import { getBuilderOptions } from "@/lib/builder/repository";
import "./builder.css";

export const metadata: Metadata = { title: "Crea tu helado | La Rosinelda" };

async function BuilderOptions() {
  await connection();
  const options = await getBuilderOptions().catch(() => null);
  if (!options) return <ShopNotice title="No pudimos cargar las opciones">Vuelve a intentarlo en unos minutos.</ShopNotice>;
  if (!options.some((option) => option.kind === "presentation") || !options.some((option) => option.kind === "flavor")) {
    return <ShopNotice title="Aún no hay opciones publicadas">El constructor se habilitará cuando esté lista la selección de sabores.</ShopNotice>;
  }

  return <Builder options={options.map(({ id, kind, name, priceInCents, demo }) => ({ id, kind, name, priceInCents, demo }))} />;
}

export default function BuilderPage() {
  return <main id="contenido" tabIndex={-1} className="shell section shop-page builder-page">
    <header className="shop-intro">
      <h1>Crea tu helado</h1>
      <p className="intro">Elige la presentación, tu sabor favorito y los toppings que quieras añadir.</p>
    </header>
    <Suspense fallback={<p className="catalog-status" role="status">Cargando opciones…</p>}>
      <BuilderOptions />
    </Suspense>
  </main>;
}
