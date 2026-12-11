import type { Metadata } from "next";
import { Open_Sans } from "next/font/google";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

const openSans = Open_Sans({
  subsets: ["latin"],
  variable: "--font-open-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "La Rosinelda | Heladería en Ibarra, Ecuador",
    template: "%s | La Rosinelda",
  },
  description:
    "Descubre nuestros sabores, crea tu helado favorito en línea y conoce el Club Rosinelda en Ibarra, Ecuador.",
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
  return <html lang="es" className={openSans.variable}><body>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <Header />
    {children}
    <SiteFooter />
  </body></html>;
}
