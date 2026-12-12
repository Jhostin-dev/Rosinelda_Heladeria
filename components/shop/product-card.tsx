import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, CircleDashed, IceCreamBowl } from "lucide-react";
import type { CatalogProduct } from "@/lib/catalog";
import { formatPrice } from "@/lib/money";
import { AddToCart } from "./add-to-cart";

export function ProductCard({ product }: { product: CatalogProduct }) {
  return (
    <article className="product-card">
      <Link href={`/catalogo/${product.id}`} className="product-media-link" aria-label={`Ver detalles de ${product.name}`}>
        <div className="product-media">
          {product.image ? (
            <Image
              src={product.image.src}
              alt={product.image.alt}
              width={product.image.width}
              height={product.image.height}
              sizes="(max-width: 600px) 92vw, (max-width: 990px) 46vw, 380px"
            />
          ) : (
            <div className="product-placeholder" aria-hidden>
              <IceCreamBowl size={46} strokeWidth={1.3} />
              <span>Imagen próximamente</span>
            </div>
          )}
          <div className="product-badges">
            <span className="product-category-pill">{product.category}</span>
            {product.demo && <span className="demo-label">Demostración</span>}
          </div>
        </div>
      </Link>
      <div className="product-details">
        <div className="product-meta-row">
          {product.purchasable ? (
            <span className="availability-pill">
              <CheckCircle2 size={14} aria-hidden /> Disponible
            </span>
          ) : (
            <span className="availability-pill availability-pending">
              <CircleDashed size={14} aria-hidden /> Precio por confirmar
            </span>
          )}
          {product.purchasable && (
            <strong className="product-price">{formatPrice(product.priceInCents)}</strong>
          )}
        </div>
        <h3>
          <Link href={`/catalogo/${product.id}`} className="product-title-link">
            {product.name}
          </Link>
        </h3>
        <p className="product-description">{product.description}</p>
        <div className="product-actions">
          {product.purchasable ? (
            <AddToCart item={{ action: "add-product", productId: product.id, quantity: 1 }} />
          ) : (
            <p className="pending-note">Próximamente disponible en línea.</p>
          )}
          <Link href={`/catalogo/${product.id}`} className="product-detail-link">
            Ver detalles <ArrowUpRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
