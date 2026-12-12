import type { Metadata } from "next";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import { PublicChrome } from "@/components/staff/navigation";
import "@fontsource-variable/open-sans";
import "./globals.css";
import "./design-v2.css";

export const metadata: Metadata = {
  title: {
    default: "La Rosinelda | Heladería en Ibarra, Ecuador",
    template: "%s | La Rosinelda",
  },
  description:
    "Descubre nuestros sabores, crea tu helado favorito en línea y conoce el Club Rosinelda en Ibarra, Ecuador.",
  icons: { icon: { url: "/images/rosinelda-logo.svg", type: "image/svg+xml" } },
  openGraph: {
    title: "La Rosinelda | Heladería en Ibarra, Ecuador",
    description:
      "Descubre nuestros sabores, crea tu helado favorito y disfruta una experiencia llena de dulzura.",
    locale: "es_EC",
    type: "website",
    siteName: "La Rosinelda",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" data-scroll-behavior="smooth"><body>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <PublicChrome><Header /></PublicChrome>
    {children}
    <PublicChrome><SiteFooter /></PublicChrome>
  </body></html>;
}
