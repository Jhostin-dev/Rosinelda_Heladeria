import Link from "next/link";
import { Suspense } from "react";
import Image from "next/image";
import { connection } from "next/server";
import { isDemoEnvironment } from "@/lib/demo-environment";
import {
  ArrowRight,
  Gift,
  IceCreamCone,
  Layers,
  MapPin,
  Sparkles,
  Utensils,
} from "lucide-react";
import { FeaturedCatalog } from "@/components/featured-catalog";
import { PromotionsSection } from "@/components/promotions-section";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { PhotoBuilder } from "@/components/shop/builder-art/photo-builder";
import { Button } from "@/components/ui/button";
import "./landing-v2.css";

export default async function Home() {
  await connection();
  const demoEnvironment = isDemoEnvironment();
  return (
    <main id="contenido" tabIndex={-1}>
      <section id="inicio" tabIndex={-1} className="v2-hero" aria-labelledby="hero-title">
        <div className="shell v2-hero-grid">
          <div className="v2-hero-copy">
            <p className="eyebrow"><MapPin size={15} aria-hidden /> La Rosinelda · Ibarra</p>
            <h1 id="hero-title">Una tarde en Ibarra <em>sabe a helado.</em></h1>
            <p className="intro">Copas, café y una carta para compartir. Ven por tu favorito o crea una combinación a tu gusto.</p>
            <div className="button-row">
              <Button asChild><Link href="/catalogo">Explorar la carta <ArrowRight size={17} aria-hidden /></Link></Button>
              <Button asChild variant="outline"><Link href="/constructor">Crea tu helado</Link></Button>
            </div>
            <a href="#visitanos" className="v2-visit-jump"><MapPin size={16} aria-hidden /> Cómo llegar</a>
          </div>
          <figure className="v2-hero-photo">
            <div><Image src="/images/catalog/copa-rosinelda.webp" alt="Copa Rosinelda servida con fruta y helado"
              fill sizes="(max-width: 740px) 92vw, 55vw" preload /></div>
            <figcaption><span>Copa Rosinelda</span><Link href="/catalogo/copa-rosinelda">Ver en la carta <ArrowRight size={15} aria-hidden /></Link></figcaption>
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
              <h2 id="helados-title">Especialidades de la casa</h2>
              <p className="intro">
                Descubre una selección de nuestras copas y especialidades.
              </p>
            </div>
            <Button asChild variant="outline" className="shop-link">
              <Link href="/catalogo">
                Ver catálogo completo <ArrowRight size={16} aria-hidden />
              </Link>
            </Button>
          </div>

          <nav className="v2-category-links" aria-label="Explorar categorías de la carta">
            {[
              ["copas", "Copas"],
              ["especialidades", "Especialidades"],
              ["cafe-bebidas", "Café y bebidas"],
            ].map(([category, label]) => <Link key={category} href={{ pathname: "/catalogo", query: { categoria: category } }}>
              {label} <ArrowRight size={15} aria-hidden />
            </Link>)}
          </nav>
          <Suspense fallback={<p className="catalog-status" role="status">Cargando helados…</p>}>
            <FeaturedCatalog />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={null}>
        <PromotionsSection />
      </Suspense>

      <section id="crea-tu-helado" tabIndex={-1} className="builder-promo section" aria-labelledby="builder-promo-title">
        <div className="shell feature-grid">
          <div className="builder-promo-visual">
            <div className="builder-promo-stage v2-photo-promo">
              <PhotoBuilder
                base="cone"
                flavor="strawberry"
                toppings={["strawberry-sauce", "sprinkles"]}
                label="Vista fotográfica ilustrativa de un cono de fresa con coberturas"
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
            {demoEnvironment && <p className="demo-label demo-environment">Entorno de demostración</p>}
            <p className="club-note">{demoEnvironment && "Usa datos ficticios para registrarte. "}Tus sellos y compras se consultan en Mi cuenta.</p>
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

      <section id="visitanos" tabIndex={-1} className="v2-visit section" aria-labelledby="visit-title">
        <div className="shell v2-visit-grid">
          <div>
            <p className="eyebrow"><MapPin size={17} aria-hidden /> Ibarra, Ecuador</p>
            <h2 id="visit-title">Visítanos</h2>
            <address>Bartolomé García 345 y Av. Teodoro Gómez de la Torre</address>
            <div className="button-row">
              <Button asChild><a href="https://maps.app.goo.gl/9uK4Ueocj9g15CEJ6">Abrir en Google Maps <ArrowRight size={17} aria-hidden /></a></Button>
            </div>
            <div className="v2-visit-social">
              <a href="https://www.instagram.com/rosinelda_ec" className="text-link">Instagram</a>
              <a href="https://www.facebook.com/rosineldaec" className="text-link">Facebook</a>
            </div>
            <PwaInstallButton />
          </div>
          <figure className="v2-visit-photo">
            <Image src="/images/catalog/banana-split.webp" alt="Banana Split de La Rosinelda" fill
              sizes="(max-width: 740px) 92vw, 45vw" />
          </figure>
        </div>
      </section>
    </main>
  );
}
