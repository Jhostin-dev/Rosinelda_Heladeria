import { useId } from "react";
import type { BuilderOption } from "@/lib/builder/model";
import { ConeBaseSvg, CupBaseSvg, ScoopSvg, ToppingSvg } from "./layers";
import { baseArt, scoopArt, toppingArt } from "./visuals";

export function OptionArt({ option }: { option: BuilderOption }) {
  const id = useId();
  if (option.kind === "flavor") {
    return <svg viewBox="87 46 194 172" aria-hidden><ScoopSvg id={id} flavor={scoopArt(option)} /></svg>;
  }
  if (option.kind === "presentation") {
    return <svg viewBox="90 160 183 181" aria-hidden>
      {baseArt(option) === "cone" ? <ConeBaseSvg id={id} /> : <CupBaseSvg id={id} />}
    </svg>;
  }
  return <svg viewBox="103 53 153 127" aria-hidden><ToppingSvg topping={toppingArt(option)} /></svg>;
}
