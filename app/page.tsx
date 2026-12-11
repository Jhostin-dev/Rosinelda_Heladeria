import Image from "next/image";
import { IceCreamCone, MapPin } from "lucide-react";
import { Header } from "@/components/header";
import { Button } from "@/components/ui/button";

export default function Home() {
  return <>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <Header />
    <main id="contenido">
      <section id="inicio" className="hero" aria-labelledby="hero-title">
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
      <section id="helados" className="shell section" aria-labelledby="helados-title">
        <h2 id="helados-title">Nuestros favoritos</h2>
        <p>El catálogo en línea aún no está disponible.</p>
      </section>
      <section id="crea-tu-helado" className="shell section" aria-labelledby="crea-title">
        <h2 id="crea-title">Crea tu helado</h2>
        <p>El constructor estará disponible en una próxima etapa.</p>
      </section>
    </main>
  </>;
}
