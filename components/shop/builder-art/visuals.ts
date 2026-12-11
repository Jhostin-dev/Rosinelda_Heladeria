import type { BuilderOption } from "@/lib/builder/model";

export type BaseArt = "cup" | "cone";
export type ScoopArt = "vanilla" | "chocolate" | "strawberry" | "cookies";
export type ToppingArt = "sprinkles" | "strawberry-sauce" | "chocolate-sauce" | "pieces";

type OptionText = Pick<BuilderOption, "id" | "name">;

function words(option: OptionText) {
  return (option.id + " " + option.name).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

export function baseArt(option: OptionText): BaseArt {
  return /\b(cono|cone|cucurucho)\b/.test(words(option)) ? "cone" : "cup";
}

export function scoopArt(option: OptionText): ScoopArt {
  const name = words(option);
  if (/\b(fresa|strawberry|frutilla)\b/.test(name)) return "strawberry";
  if (/\b(cookies?|oreo|galletas?)\b/.test(name)) return "cookies";
  if (/\b(chocolate|cacao)\b/.test(name)) return "chocolate";
  return "vanilla";
}

export function toppingArt(option: OptionText): ToppingArt {
  const name = words(option);
  if (/\b(fresa|strawberry|frutilla)\b/.test(name)) return "strawberry-sauce";
  if (/\b(chispas|sprinkles|grageas)\b/.test(name)) return "sprinkles";
  if (/\b(chocolate|cacao)\b/.test(name)) return "chocolate-sauce";
  return "pieces";
}
