import Link from "next/link";
import { Clock, MapPin, Phone, Share2 } from "lucide-react";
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
            <Link href="/caja">Acceso a caja</Link>
            <Link href="/sucursales">Sucursales</Link>
          </div>
        </nav>

        <div className="footer-col">
          <h2>Local y atención</h2>
          <ul className="footer-info-list">
            <li>
              <MapPin size={16} aria-hidden />
              <span>Ubicación: Ibarra, Ecuador (dirección exacta por confirmar en configuración)</span>
            </li>
            <li>
              <Clock size={16} aria-hidden />
              <span>Horarios: por confirmar según sucursal</span>
            </li>
            <li>
              <Phone size={16} aria-hidden />
              <span>Contacto oficial: disponible próximamente</span>
            </li>
            <li>
              <Share2 size={16} aria-hidden />
              <span>Redes sociales: canales oficiales por publicar</span>
            </li>
          </ul>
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
