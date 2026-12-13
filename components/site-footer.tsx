import Image from "next/image";
import Link from "next/link";
import { MapPin, Share2 } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { navigation } from "@/lib/navigation";

export function SiteFooter() {
  return (
    <footer id="contacto" tabIndex={-1} className="site-footer">
      <div className="shell footer-grid">
        <div className="footer-brand-col">
          <Link className="footer-logo-link" href="/#inicio" aria-label="La Rosinelda, volver al inicio">
            <BrandLogo />
          </Link>
          <p className="footer-place">
            <MapPin size={17} aria-hidden /> Ibarra, Ecuador
          </p>
          <p className="footer-tagline">
            Heladería, frutería y cafetería pensada para compartir momentos dulces.
          </p>
        </div>

        <nav aria-label="Navegación del pie de página" className="footer-col">
          <h2>Explora</h2>
          <div className="footer-links">
            {navigation.map(([label, href]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
            <Link href="/carrito">Tu carrito</Link>
            <Link href="/mi-cuenta">Mi cuenta</Link>
            <Link href="/mis-pedidos">Mis pedidos</Link>
            <Link href="/mis-recompensas">Mis recompensas</Link>
            <Link href="/iniciar-sesion">Acceso del personal</Link>
            <Link href="/sucursales">Sucursales</Link>
          </div>
        </nav>

        <div className="footer-col">
          <h2>Encuéntranos</h2>
          <ul className="footer-info-list">
            <li>
              <MapPin size={16} aria-hidden />
              <span>Bartolomé García 345 y Av. Teodoro Gómez de la Torre, Ibarra, Ecuador.</span>
            </li>
            <li>
              <Share2 size={16} aria-hidden />
              <span><a href="https://www.instagram.com/rosinelda_ec">Instagram</a> · <a href="https://www.facebook.com/rosineldaec">Facebook</a></span>
            </li>
          </ul>
          <figure className="footer-map">
            <Image
              src="/images/mapa-ibarra.webp"
              alt="Mapa de Ibarra con la ubicación de La Rosinelda marcada"
              width={960}
              height={560}
              sizes="(max-width: 700px) 92vw, 420px"
            />
            <figcaption><a href="https://www.openstreetmap.org/copyright">© colaboradores de OpenStreetMap</a></figcaption>
          </figure>
          <a className="footer-directions" href="https://maps.app.goo.gl/9uK4Ueocj9g15CEJ6">Ir a Google Maps</a>
        </div>
      </div>

      <div className="shell footer-bottom">
        <p>© {new Date().getFullYear()} La Rosinelda · Rosinelda Smart. Todos los derechos reservados.</p>
        <p className="footer-legal">
          Información comercial sujeta a disponibilidad en tienda.
        </p>
      </div>
    </footer>
  );
}
