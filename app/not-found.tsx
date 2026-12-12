import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main id="contenido" tabIndex={-1} className="shell section shop-page">
    <header className="shop-intro">
      <h1>No encontramos esta página</h1>
      <p className="intro">Si buscabas un pedido, revisa el código en el enlace de confirmación.</p>
      <div className="button-row">
        <Button asChild><Link href="/">Volver al inicio</Link></Button>
        <Button asChild variant="outline"><Link href="/mis-pedidos">Ver mis pedidos</Link></Button>
      </div>
    </header>
  </main>;
}
