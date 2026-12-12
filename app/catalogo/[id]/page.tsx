import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleDashed, IceCreamBowl } from "lucide-react";
import { connection } from "next/server";
import { getProduct } from "@/lib/catalog";
import { formatPrice } from "@/lib/money";
import { AddToCart } from "@/components/shop/add-to-cart";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const product = await getProduct(id).catch(() => null);
  if (!product || product.demo) {
    return { title: "Producto no encontrado" };
  }
  return {
    title: product.name,
    description: product.description,
  };
}

export default async function ProductDetailPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const product = await getProduct(id).catch(() => null);

  if (!product || product.demo) {
    notFound();
  }

  return (
    <main id="contenido" tabIndex={-1} className="shell section shop-page">
      <nav aria-label="Ruta de navegación" className="breadcrumb">
        <Link href="/catalogo" className="text-link">
          <ArrowLeft size={16} aria-hidden /> Volver al catálogo
        </Link>
      </nav>

      <article className="product-detail-layout">
        <div className="product-detail-media">
          {product.image ? (
            <Image
              src={product.image.src}
              alt={product.image.alt}
              width={product.image.width}
              height={product.image.height}
              sizes="(max-width: 768px) 92vw, 520px"
              preload
            />
          ) : (
            <div className="product-placeholder product-detail-placeholder" aria-hidden>
              <IceCreamBowl size={64} strokeWidth={1.25} />
              <span>Imagen próximamente</span>
            </div>
          )}
        </div>

        <div className="product-detail-info">
          <div className="product-detail-badges">
            <span className="product-category-pill">{product.category}</span>
            {product.purchasable ? (
              <span className="availability-pill">
                <CheckCircle2 size={14} aria-hidden /> Disponible
              </span>
            ) : (
              <span className="availability-pill availability-pending">
                <CircleDashed size={14} aria-hidden /> Precio por confirmar
              </span>
            )}
            {product.demo && <span className="demo-label">Producto de demostración</span>}
          </div>

          <h1>{product.name}</h1>
          {product.purchasable ? (
            <p className="product-detail-price">{formatPrice(product.priceInCents)}</p>
          ) : (
            <p className="product-detail-price product-detail-price-pending">Precio por confirmar</p>
          )}
          <p className="intro">{product.description}</p>

          <div className="product-detail-actions">
            {product.purchasable ? (
              <AddToCart item={{ action: "add-product", productId: product.id, quantity: 1 }} />
            ) : (
              <p className="pending-note">Este producto estará disponible para compra en línea en cuanto confirmemos su precio.</p>
            )}
          </div>
        </div>
      </article>
    </main>
  );
}
