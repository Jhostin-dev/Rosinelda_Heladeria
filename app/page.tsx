import { Suspense } from "react";
import Image from "next/image";
import { Gift, IceCreamCone, MapPin, Smartphone, Utensils } from "lucide-react";
import { Availability } from "@/components/availability";
import { FeaturedCatalog } from "@/components/featured-catalog";
import { SiteFooter } from "@/components/site-footer";
import { Header } from "@/components/header";
import { Button } from "@/components/ui/button";

export default function Home() {
  return <>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <Header />
    <main id="contenido" tabIndex={-1}>
      <section id="inicio" tabIndex={-1} className="hero" aria-labelledby="hero-title">
        <div className="shell hero-grid">
          <div className="hero-copy">
            <p className="eyebrow"><MapPin size={15} aria-hidden /> Ibarra, Ecuador</p>
            <h1 id="hero-title">¡Endulza<br /> <em>tu día!</em></h1>
            <p className="intro">Descubre sabores irresistibles, crea tu helado perfecto y disfruta cada momento con La Rosinelda.</p>
            <div className="button-row">
              <Button asChild><a href="#helados">Explorar sabores</a></Button>
              <Button asChild variant="outline"><a href="#crea-tu-helado">Crea tu helado</a></Button>
            </div>
          </div>
          <figure className="hero-visual">
            <div className="hero-blob" aria-hidden />
            <div className="hero-photo">
              <Image src="/images/copa-rosinelda.webp" alt="Copa Rosinelda con helado, fruta y una fresa encima" fill sizes="(max-width: 700px) 80vw, (max-width: 1100px) 39vw, 460px" preload />
            </div>
            <IceCreamCone className="hero-stamp" size={48} strokeWidth={1.4} aria-hidden />
            <figcaption>Copa Rosinelda</figcaption>
          </figure>
        </div>
      </section>
      <section id="helados" tabIndex={-1} className="catalog section" aria-labelledby="helados-title">
        <div className="shell">
          <h2 id="helados-title">Nuestros favoritos</h2>
          <Suspense fallback={<p className="catalog-status" role="status">Cargando helados…</p>}>
            <FeaturedCatalog />
          </Suspense>
          <div id="crea-tu-helado" tabIndex={-1} className="builder-note">
            <Utensils size={22} aria-hidden />
            <div>
              <h3>Crea tu helado</h3>
              <p>El constructor estará disponible en una próxima etapa.</p>
            </div>
          </div>
        </div>
      </section>
      <section id="club" tabIndex={-1} className="club section" aria-labelledby="club-title">
        <div className="shell feature-grid">
          <div>
            <p className="eyebrow"><Gift size={16} aria-hidden /> Club Rosinelda</p>
            <h2 id="club-title">Cada compra te acerca a un helado gratis</h2>
            <p className="intro">Por cada 10 compras válidas, recibe un helado de recompensa.</p>
            <Availability label="Únete al club" description="La inscripción al Club Rosinelda estará disponible en una próxima etapa." />
          </div>
          <figure className="loyalty-card">
            <div className="loyalty-heading"><span>Club Rosinelda</span><IceCreamCone size={30} aria-hidden /></div>
            <div className="loyalty-stamps" role="img" aria-label="Tarjeta ilustrativa con diez espacios vacíos y un regalo en el último">
              {Array.from({ length: 10 }, (_, index) => <span key={index} aria-hidden>
                {index === 9 ? <Gift size={23} /> : index + 1}
              </span>)}
            </div>
            <figcaption>Vista ilustrativa de la tarjeta</figcaption>
          </figure>
        </div>
      </section>
      <section className="install section" aria-labelledby="install-title">
        <div className="shell feature-grid">
          <div className="app-preview" aria-hidden>
            <div className="app-preview-screen">
              <Smartphone size={31} strokeWidth={1.5} />
              <Image src="/images/rosinelda.webp" width={80} height={80} alt="" />
              <span>La Rosinelda</span>
            </div>
          </div>
          <div>
            <h2 id="install-title">Tu heladería favorita, siempre contigo</h2>
            <p className="intro">En una próxima etapa podrás instalar nuestra aplicación web (PWA) para consultar productos, gestionar pedidos y ver tus recompensas.</p>
          </div>
        </div>
      </section>
    </main>
    <SiteFooter />
  </>;
}
