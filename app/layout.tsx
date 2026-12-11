import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "La Rosinelda | Heladería en Ibarra",
  description: "Descubre La Rosinelda, heladería de Ibarra, Ecuador, y conoce el Club Rosinelda.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
