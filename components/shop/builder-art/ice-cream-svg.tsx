import { useId } from "react";
import { BaseRimSvg, ConeBaseSvg, CupBaseSvg, ScoopSvg, ToppingSvg } from "./layers";
import type { BaseArt, ScoopArt, ToppingArt } from "./visuals";

export function IceCreamSvg({ base, flavor, toppings, label }: {
  base: BaseArt;
  flavor: ScoopArt;
  toppings: readonly ToppingArt[];
  label: string;
}) {
  const id = useId();
  const cup = base === "cup";
  return <svg className="ice-cream-art" viewBox="0 18 360 336" fill="none" role="img" aria-labelledby={id + "-title"}>
    <title id={id + "-title"}>{label}</title>
    <defs><radialGradient id={id + "-shadow"}>
      <stop stopColor="#692938" stopOpacity=".36" /><stop offset=".56" stopColor="#692938" stopOpacity=".17" /><stop offset="1" stopColor="#692938" stopOpacity="0" />
    </radialGradient></defs>
    <ellipse cx="181" cy={cup ? "320" : "335"} rx={cup ? "95" : "67"} ry="14" fill={`url(#${id}-shadow)`} />
    {cup ? <CupBaseSvg id={id} /> : <ConeBaseSvg id={id} />}
    <ScoopSvg key={flavor} id={id} flavor={flavor} />
    {toppings.map((topping) => <ToppingSvg key={topping} topping={topping} />)}
    <BaseRimSvg cup={cup} />
  </svg>;
}
