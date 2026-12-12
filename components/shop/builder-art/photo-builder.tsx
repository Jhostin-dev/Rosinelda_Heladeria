import { useId } from "react";
import { ToppingSvg } from "./layers";
import type { BaseArt, ScoopArt, ToppingArt } from "./visuals";

// Vista previa "fotorrealista" experimental: compone el helado con capas
// fotográficas (PNG/WebP con transparencia) en lugar de dibujarlo con SVG.
// Las capas proceden de `public/images/builder/` (paquete proporcionado por el
// cliente). La base, la bola y las coberturas se superponen en un mismo encuadre.
//
// Nota: las coberturas de demostración (Chispas, Salsa de fresa) NO tienen
// recurso fotográfico en el paquete; se renderizan con el SVG clásico como
// fallback visible y etiquetado (nunca se sustituye por otro ingrediente).

const scoopImages: Record<ScoopArt, string> = {
  vanilla: "/images/builder/scoop-vanilla.webp",
  chocolate: "/images/builder/scoop-chocolate.webp",
  strawberry: "/images/builder/scoop-strawberry.webp",
  cookies: "/images/builder/scoop-vanilla.webp", // sin recurso; fallback vainilla
};

const baseImages: Record<BaseArt, string> = {
  cone: "/images/builder/base-cone.webp",
  cup: "/images/builder/base-cup.webp",
};

// Geometría (viewBox 0 0 360 440). Valores iniciales calibrados a mano;
// si el cliente observa desalineaciones, se ajustan aquí.
const layout = {
  cone: { base: { x: 105, y: 200, w: 149, h: 240 }, scoop: { x: 99, y: 55, w: 161, h: 150 }, toppingShift: 0 },
  cup: { base: { x: 80, y: 273, w: 200, h: 167 }, scoop: { x: 95, y: 124, w: 170, h: 159 }, toppingShift: 55 },
} as const;

export function PhotoBuilder({ base, flavor, toppings, label }: {
  base: BaseArt;
  flavor: ScoopArt;
  toppings: readonly ToppingArt[];
  label: string;
}) {
  const id = useId();
  const cup = base === "cup";
  const cfg = cup ? layout.cup : layout.cone;

  return <svg className="ice-cream-art photo-builder" viewBox="0 0 360 440" role="img" aria-labelledby={id + "-title"}>
    <title id={id + "-title"}>{label}</title>
    <defs>
      <radialGradient id={id + "-floor"} cx="50%" cy="50%" r="50%">
        <stop stopColor="#4a1d24" stopOpacity=".32" />
        <stop offset="1" stopColor="#4a1d24" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Sombra ambiental sobre la superficie */}
    <ellipse cx="180" cy="424" rx="118" ry="20" fill={`url(#${id}-floor)`} />

    {/* Base (recipiente) */}
    <image data-base={base} href={baseImages[base]} x={cfg.base.x} y={cfg.base.y} width={cfg.base.w} height={cfg.base.h}
      preserveAspectRatio="xMidYMax meet" />

    {/* Logotipo auténtico sobre el vaso (el recurso trae un logo generado no oficial) */}
    {cup && <image href="/images/rosinelda-logo.svg" x="150" y="360" width="60" height="60"
      preserveAspectRatio="xMidYMid meet" opacity="0.95" />}

    {/* Bola de helado (sabor) */}
    <image data-scoop={flavor} href={scoopImages[flavor]} x={cfg.scoop.x} y={cfg.scoop.y} width={cfg.scoop.w} height={cfg.scoop.h}
      preserveAspectRatio="xMidYMax meet" />

    {/* Coberturas: fallback SVG (visible y etiquetado) para los que no tienen foto */}
    {toppings.map((topping) => (
      <g key={topping} transform={`translate(0 ${cfg.toppingShift - (cfg.scoop.y - 55)})`}>
        <ToppingSvg topping={topping} />
      </g>
    ))}
  </svg>;
}
