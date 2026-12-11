import Link from "next/link";
import { MapPin } from "lucide-react";
import { navigation } from "@/lib/navigation";

export function SiteFooter() {
  return <footer id="contacto" tabIndex={-1} className="site-footer">
    <div className="shell footer-grid">
      <div>
        <Link className="footer-brand" href="/#inicio">La Rosinelda</Link>
        <p className="footer-place"><MapPin size={17} aria-hidden /> Ibarra, Ecuador</p>
        <p>Heladería, frutería y cafetería desde 1988.</p>
      </div>
      <nav aria-label="Navegación del pie de página" className="footer-links">
        {navigation.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        <Link href="/caja">Acceso a caja</Link>
        <Link href="/sucursales">Sucursales</Link>
      </nav>
      <div>
        <h2>Contacto y redes</h2>
        <p>Los canales oficiales, la dirección y los horarios se publicarán aquí cuando estén confirmados.</p>
      </div>
    </div>
  </footer>;
}
