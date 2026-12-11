import Image from "next/image";
import { IceCreamBowl } from "lucide-react";
import { getFeaturedProducts, type FeaturedProduct } from "@/lib/catalog";
import { Availability } from "./availability";

const price = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });

function ProductCard({ product }: { product: FeaturedProduct }) {
  return <article className="product-card">
    <Image {...product.image} alt={product.image.alt} sizes="(max-width: 700px) 90vw, 360px" />
    <div className="product-details">
      <h3>{product.name}</h3>
      <p>{product.description}</p>
      <strong>{price.format(product.priceInCents / 100)}</strong>
      <Availability label="Agregar al carrito" description="Los pedidos en línea estarán disponibles en una próxima etapa." variant="outline" />
    </div>
  </article>;
}

export async function FeaturedCatalog() {
  const products = await getFeaturedProducts().catch((error: unknown) => {
    console.error("Error al consultar productos destacados", error);
    return null;
  });

  return products?.length ? <div className="product-grid">
    {products.map((product) => <ProductCard key={product.id} product={product} />)}
  </div> : <div className="catalog-status">
    <span className="catalog-icon"><IceCreamBowl size={30} strokeWidth={1.6} aria-hidden /></span>
    <div>
      <h3>{products ? "El catálogo en línea aún no está disponible" : "No pudimos cargar los helados"}</h3>
      <p>{products ? "Aquí podrás consultar los sabores y precios cuando publiquemos la carta." : "Vuelve a intentarlo en unos minutos."}</p>
    </div>
  </div>;
}
