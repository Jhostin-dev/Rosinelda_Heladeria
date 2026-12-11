import Image from "next/image";
import { IceCreamBowl } from "lucide-react";
import { connection } from "next/server";
import { getProducts, type CatalogProduct } from "@/lib/catalog";
import { formatPrice } from "@/lib/money";
import { AddToCart } from "./shop/add-to-cart";
import { ShopNotice } from "./shop/notice";

function ProductCard({ product }: { product: CatalogProduct }) {
  return <article className="product-card">
    {product.image
      ? <Image {...product.image} alt={product.image.alt} sizes="(max-width: 600px) 90vw, (max-width: 990px) 45vw, 380px" />
      : <div className="product-placeholder" aria-hidden><IceCreamBowl size={44} strokeWidth={1.25} /></div>}
    <div className="product-details">
      <p className="product-category">{product.category}</p>
      <h3>{product.name}</h3>
      <p>{product.description}</p>
      {product.demo && <p className="demo-label">Producto de demostración</p>}
      <strong>{formatPrice(product.priceInCents)}</strong>
      <AddToCart item={{ action: "add-product", productId: product.id, quantity: 1 }} />
    </div>
  </article>;
}

export async function FeaturedCatalog({ featured = true }: { featured?: boolean }) {
  await connection();
  const products = await getProducts(featured).catch(() => {
    console.error("No se pudieron leer los productos publicados.");
    return null;
  });

  if (!products) return <ShopNotice title="No pudimos cargar los helados">Vuelve a intentarlo en unos minutos.</ShopNotice>;
  if (!products.length) return <ShopNotice title="Aún no hay helados publicados">
    Cuando publiquemos la carta, podrás consultar aquí los sabores y precios.
  </ShopNotice>;

  return <div className="product-grid">
    {products.map((product) => <ProductCard key={product.id} product={product} />)}
  </div>;
}
