import { useId } from "react";
import { BaseRimSvg, ConeBaseSvg, CupBaseSvg, ScoopSvg, ToppingSvg } from "./layers";
import type { BaseArt, ScoopArt, ToppingArt } from "./visuals";

// Vista previa "realista" del helado.
// Reutiliza las mismas capas de arte que la versión SVG clásica (conservando los
// atributos data-scoop / data-base / data-topping que verifican las pruebas y el
// mapeo de sabores) y añade una pasada de iluminación: sombra difusa, brillo
// especular, oclusión ambiental y luz de borde. El cambio es únicamente visual:
// precios, recetas y cantidades se comparten con la versión clásica.
export function RealisticIceCream({ base, flavor, toppings, label }: {
  base: BaseArt;
  flavor: ScoopArt;
  toppings: readonly ToppingArt[];
  label: string;
}) {
  const id = useId();
  const cup = base === "cup";

  return <svg className="ice-cream-art ice-cream-art-realistic" viewBox="0 18 360 336" fill="none"
    role="img" aria-labelledby={id + "-title"}>
    <title id={id + "-title"}>{label}</title>
    <defs>
      <filter id={id + "-shadow"} x="-45%" y="-45%" width="190%" height="190%" colorInterpolationFilters="sRGB">
        <feDropShadow dx="0" dy="10" stdDeviation="11" floodColor="#4a1d24" floodOpacity="0.38" />
      </filter>
      <filter id={id + "-blur12"} x="-80%" y="-80%" width="260%" height="260%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation="12" />
      </filter>
      <filter id={id + "-blur5"} x="-80%" y="-80%" width="260%" height="260%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      <radialGradient id={id + "-specular"} cx="40%" cy="24%" r="64%">
        <stop offset="0" stopColor="#ffffff" stopOpacity=".46" />
        <stop offset=".46" stopColor="#ffffff" stopOpacity=".13" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Sombra ambiental sobre la superficie */}
    <ellipse cx="181" cy={cup ? "322" : "337"} rx={cup ? "106" : "78"} ry={cup ? "18" : "14"}
      fill="#4a1d24" opacity=".28" filter={`url(#${id}-blur12)`} />

    {/* Helado con sombra proyectada suave */}
    <g filter={`url(#${id}-shadow)`}>
      {cup ? <CupBaseSvg id={id} /> : <ConeBaseSvg id={id} />}
      <ScoopSvg key={flavor} id={id} flavor={flavor} />
      {toppings.map((topping) => <ToppingSvg key={topping} topping={topping} />)}
      <BaseRimSvg cup={cup} />
    </g>

    {/* Brillo especular sobre la bola */}
    <ellipse cx="174" cy="124" rx="70" ry="46" fill={`url(#${id}-specular)`} transform="rotate(-16 174 124)" />

    {/* Luz de borde superior para dar volumen */}
    <path d="M124 106c13-22 36-33 63-32" fill="none" stroke="#ffffff" strokeWidth="6"
      strokeLinecap="round" opacity=".28" filter={`url(#${id}-blur5)`} />

    {/* Oclusión ambiental donde la bola se apoya en el recipiente */}
    <ellipse cx="181" cy="180" rx="72" ry="16" fill="#4a1d24" opacity=".16" filter={`url(#${id}-blur5)`} />
  </svg>;
}
