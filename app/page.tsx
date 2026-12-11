import Link from "next/link";
import { Suspense } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  IceCreamCone,
  Layers,
  MapPin,
  Smartphone,
  Sparkles,
  Utensils,
} from "lucide-react";
import { FeaturedCatalog } from "@/components/featured-catalog";
import { PromotionsSection } from "@/components/promotions-section";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { BrandLogo } from "@/components/brand-logo";
import { IceCreamSvg } from "@/components/shop/builder-art/ice-cream-svg";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main id="contenido" tabIndex={-1}>
      <section id="inicio" tabIndex={-1} className="hero" aria-labelledby="hero-title">
        <div className="hero-backdrop" aria-hidden>
          <span className="hero-orb hero-orb-beige" />
          <span className="hero-orb hero-orb-blue" />
          <span className="hero-orb hero-orb-yellow" />
        </div>
        <div className="shell hero-grid">
          <div className="hero-copy" data-enter>
            <p className="eyebrow">
              <MapPin size={15} aria-hidden /> Ibarra, Ecuador
            </p>
            <h1 id="hero-title">
              ¡Cada momento sabe mejor con <em>La Rosinelda!</em>
            </h1>
            <p className="intro">
              Descubre nuestros sabores, crea tu helado favorito y disfruta una experiencia llena de dulzura.
            </p>
            <div className="button-row">
              <Button asChild>
                <a href="#helados">
                  Explorar helados <ArrowRight size={17} aria-hidden />
                </a>
              </Button>
              <Button asChild variant="outline">
                <Link href="/constructor">Crea tu helado</Link>
              </Button>
            </div>
          </div>

          <figure className="hero-visual" data-enter>
            <div className="hero-blob" aria-hidden />
            <div className="hero-photo">
              <Image
                src="/images/copa-rosinelda.webp"
                alt="Copa Rosinelda con helado, fruta fresca y una fresa encima"
                fill
                sizes="(max-width: 700px) 84vw, (max-width: 1100px) 42vw, 480px"
                preload
              />
            </div>
            <div className="hero-stamp" aria-hidden>
              <IceCreamCone size={32} strokeWidth={1.6} />
            </div>
            <figcaption>Copa Rosinelda</figcaption>
          </figure>
        </div>
      </section>

      <section id="helados" tabIndex={-1} className="catalog section" aria-labelledby="helados-title">
        <div className="shell">
          <div className="section-header-split">
            <div>
              <p className="eyebrow">
                <IceCreamCone size={15} aria-hidden /> Nuestra carta
              </p>
              <h2 id="helados-title">Catálogo de helados</h2>
              <p className="intro">
                Productos publicados en tiempo real desde nuestra tienda. Filtra por categoría y agrégalos directo a tu carrito.
              </p>
            </div>
            <Button asChild variant="outline" className="shop-link">
              <Link href="/catalogo">
                Ver catálogo completo <ArrowRight size={16} aria-hidden />
              </Link>
            </Button>
          </div>

          <Suspense fallback={<p className="catalog-status" role="status">Cargando helados…</p>}>
            <FeaturedCatalog featured={false} />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={null}>
        <PromotionsSection />
      </Suspense>

      <section id="crea-tu-helado" tabIndex={-1} className="builder-promo section" aria-labelledby="builder-promo-title">
        <div className="shell feature-grid">
          <div className="builder-promo-visual">
            <div className="builder-promo-stage">
              <IceCreamSvg
                base="cone"
                flavor="strawberry"
                toppings={["strawberry-sauce", "sprinkles"]}
                label="Ilustración de un helado en cono personalizado con sabor fresa y toppings"
              />
            </div>
          </div>
          <div>
            <p className="eyebrow">
              <Utensils size={15} aria-hidden /> Personalización
            </p>
            <h2 id="builder-promo-title">Tu helado, a tu manera.</h2>
            <p className="intro">
              Arma tu combinación ideal paso a paso en nuestro constructor interactivo y agrégala directo a tu pedido.
            </p>
            <ol className="builder-steps-list">
              <li>
                <Layers size={17} aria-hidden />
                <span><strong>Presentación:</strong> elige entre copa o cono.</span>
              </li>
              <li>
                <IceCreamCone size={17} aria-hidden />
                <span><strong>Sabor:</strong> selecciona tu sabor favorito de la carta.</span>
              </li>
              <li>
                <Sparkles size={17} aria-hidden />
                <span><strong>Toppings y cantidad:</strong> añade tus complementos y define cuántas porciones quieres.</span>
              </li>
            </ol>
            <Button asChild>
              <Link href="/constructor">
                Crear mi helado <ArrowRight size={17} aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section id="club" tabIndex={-1} className="club section" aria-labelledby="club-title">
        <div className="shell feature-grid">
          <div>
            <p className="eyebrow">
              <Gift size={16} aria-hidden /> Club Rosinelda
            </p>
            <h2 id="club-title">Cada compra te acerca a un helado gratis.</h2>
            <p className="intro">
              Por cada diez compras válidas, el cliente obtiene una recompensa.
            </p>
            <div className="button-row club-actions">
              <Button asChild>
                <Link href="/registro">Únete al club <ArrowRight size={17} aria-hidden /></Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/iniciar-sesion">Ya tengo cuenta</Link>
              </Button>
            </div>
            <p className="club-note">Registro ficticio para la demostración. Tus sellos y compras se consultan en Mi cuenta.</p>
          </div>
          <figure className="loyalty-card">
            <div className="loyalty-heading">
              <span>Club Rosinelda</span>
              <IceCreamCone size={30} aria-hidden />
            </div>
            <div
              className="loyalty-stamps"
              role="img"
              aria-label="Tarjeta ilustrativa con diez espacios para sellos y un regalo en el décimo espacio"
            >
              {Array.from({ length: 10 }, (_, index) => (
                <span key={index} aria-hidden>
                  {index === 9 ? <Gift size={22} /> : index + 1}
                </span>
              ))}
            </div>
            <figcaption>Tarjeta ilustrativa · Tus sellos reales aparecen en Mi cuenta</figcaption>
          </figure>
        </div>
      </section>

      <section id="nosotros" tabIndex={-1} className="story section" aria-labelledby="story-title">
        <div className="shell story-grid">
          <div className="story-copy">
            <p className="eyebrow">
              <HeartHandshake size={15} aria-hidden /> Identidad local
            </p>
            <h2 id="story-title">Cercanía, calidad y dulzura en Ibarra</h2>
            <p className="intro">
              En La Rosinelda preparamos cada copa, cono y combinación con dedicación para acompañarte en tus tardes en familia, con amigos o en un antojo especial.
            </p>
          </div>
          <div className="story-pillars">
            <article className="story-pillar">
              <h3>Cercanía</h3>
              <p>Un espacio pensado para disfrutar con tranquilidad en el corazón de Ibarra.</p>
            </article>
            <article className="story-pillar">
              <h3>Calidad</h3>
              <p>Ingredientes seleccionados y preparación cuidada en cada presentación.</p>
            </article>
            <article className="story-pillar">
              <h3>Alegría</h3>
              <p>Sabores y combinaciones para personalizar cada visita a tu gusto.</p>
            </article>
          </div>
        </div>
      </section>

      <section id="app" tabIndex={-1} className="install section" aria-labelledby="install-title">
        <div className="shell feature-grid">
          <div className="app-preview" aria-hidden>
            <div className="app-preview-screen">
              <Smartphone size={31} strokeWidth={1.5} />
              <BrandLogo />
            </div>
          </div>
          <div>
            <p className="eyebrow">
              <Smartphone size={15} aria-hidden /> Experiencia móvil
            </p>
            <h2 id="install-title">Tu heladería favorita, siempre contigo</h2>
            <p className="intro">
              Rosinelda Smart está optimizada para celulares: explora el catálogo, arma tu helado y gestiona tu carrito desde cualquier pantalla.
            </p>
            <div className="pwa-actions">
              <PwaInstallButton />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
