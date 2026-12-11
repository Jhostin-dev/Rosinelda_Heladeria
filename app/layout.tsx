import type { Metadata } from "next";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import "@fontsource-variable/open-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "La Rosinelda | Heladería en Ibarra",
  description: "Descubre La Rosinelda, heladería de Ibarra, Ecuador, y conoce el Club Rosinelda.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <Header />
    {children}
    <SiteFooter />
  </body></html>;
}
