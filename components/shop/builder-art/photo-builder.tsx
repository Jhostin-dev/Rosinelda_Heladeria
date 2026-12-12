import { useId } from "react";
import type { BaseArt, ScoopArt, ToppingArt } from "./visuals";

const assetRoot = "/images/builder/";
const scoopImages: Record<ScoopArt, string> = {
  vanilla: "scoop-vanilla.webp",
  chocolate: "scoop-chocolate.webp",
  strawberry: "scoop-strawberry.webp",
  cookies: "scoop-vanilla.webp",
};

const scene = {
  cone: {
    base: { x: 143, y: 129, width: 134, height: 215 },
    scoop: { x: 132, y: 49, width: 156, height: 148 },
    // The front edge follows the irregular waffle rim in the source cutout.
    lip: "M143 154 Q156 176 182 184 Q194 195 208 183 Q241 170 263 156 L278 143 V347 H143Z",
    contact: "M158 174 Q197 203 265 157",
    ground: 345,
  },
  cup: {
    base: { x: 110, y: 181, width: 200, height: 161 },
    scoop: { x: 125, y: 93, width: 170, height: 154 },
    lip: "M110 205 Q130 226 194 225 Q267 224 310 202 V344 H110Z",
    contact: "M127 216 Q196 237 292 212",
    ground: 343,
  },
} as const;

// Cropped from the generated chocolate contact sheet. The view boxes and
// outlines discard the diffuse background around each photographic fragment.
const chipShapes = [
  { box: "50 205 283 265", outline: "M55 400Q62 375 95 337L165 267Q198 228 230 211Q246 201 258 232L327 408Q342 441 300 454Q232 460 155 451Q71 477 55 429Z" },
  { box: "452 218 267 253", outline: "M455 293Q448 280 482 269L620 228Q666 215 665 245L665 294Q675 333 707 353L711 388Q698 405 676 411Q628 454 550 465Q500 478 483 447Z" },
  { box: "824 203 262 285", outline: "M829 393L1015 223Q1048 198 1059 212L1075 267Q1074 281 1080 309Q1063 350 1070 388L1056 430Q1022 467 993 484Q958 486 929 457L851 430Q824 411 829 393Z" },
] as const;

const pieces = [
  [36, 18, 7, -16], [49, 16, 5, 10], [59, 22, 8, 23], [70, 29, 7, 4],
  [26, 31, 8, -20], [42, 32, 9, 17], [53, 36, 7, -8], [77, 43, 8, 15],
  [18, 46, 6, 28], [32, 48, 8, -12], [47, 49, 7, 35], [64, 49, 9, -13],
  [23, 62, 8, 16], [40, 62, 7, 23], [58, 66, 7, -27], [72, 65, 6, 24],
  [35, 75, 6, -15], [52, 77, 6, 10], [62, 76, 5, 23],
] as const;

// Tight silhouettes leave only the glossy sauce and its downward drips.
const drizzleOutline = "M195 527Q218 425 293 351Q407 214 568 132Q738 38 846 23Q986 31 1024 74Q1063 122 1091 173Q1037 109 982 91Q917 74 853 98Q762 131 685 148Q620 160 563 201Q485 254 398 300Q303 362 251 432Q220 473 201 548Z "
  + "M208 621Q303 518 423 466Q535 432 650 355Q805 258 945 205Q1063 171 1129 205Q1229 239 1253 322L1274 397Q1244 334 1201 302Q1142 266 1084 290Q1028 313 959 344Q844 391 758 423Q671 467 622 503Q587 536 602 590Q627 648 600 677Q575 700 561 657Q555 623 568 592Q582 548 540 539Q460 552 386 598Q281 657 233 723Q209 764 231 795Q178 758 185 695Q187 652 208 621Z "
  + "M328 994Q351 919 450 857Q538 806 624 772Q739 711 812 636Q891 560 979 545Q1043 534 1120 492Q1221 438 1280 456Q1338 469 1340 541Q1346 609 1323 646Q1325 585 1281 565Q1233 550 1171 584Q1110 616 1050 644Q1005 667 1009 726Q1018 776 1026 828Q1031 874 1002 878Q974 878 974 840Q981 802 964 765Q949 735 917 751Q850 785 781 809Q704 833 635 862Q544 897 435 940Q376 965 328 994Z";

export function PhotoBuilder({ base, flavor, toppings, label }: {
  base: BaseArt;
  flavor: ScoopArt;
  toppings: readonly ToppingArt[];
  label: string;
}) {
  const id = useId();
  const cup = base === "cup";
  const cfg = scene[base];
  const scoop = assetRoot + scoopImages[flavor];
  const vessel = assetRoot + (cup ? "base-cup.webp" : "base-cone.webp");

  return <svg className="ice-cream-art photo-builder" viewBox="0 0 420 380" role="img" aria-labelledby={id + "-title"}>
    <title id={id + "-title"}>{label}</title>
    <defs>
      <radialGradient id={id + "-floor"}>
        <stop stopColor="#482815" stopOpacity=".36" />
        <stop offset=".48" stopColor="#482815" stopOpacity=".16" />
        <stop offset="1" stopColor="#482815" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={id + "-steel"} x2="1" y2="1">
        <stop stopColor="#81756b" />
        <stop offset=".38" stopColor="#f8f0df" />
        <stop offset=".67" stopColor="#b2a695" />
        <stop offset="1" stopColor="#6c5b4a" />
      </linearGradient>
      <filter id={id + "-contact-shadow"} x="-20%" y="-80%" width="140%" height="260%">
        <feGaussianBlur stdDeviation="3.5" />
      </filter>
      <mask id={id + "-scoop-mask"} maskUnits="userSpaceOnUse" {...cfg.scoop} style={{ maskType: "alpha" }}>
        <image href={scoop} {...cfg.scoop} preserveAspectRatio="none" />
      </mask>
      <clipPath id={id + "-front-lip"}><path d={cfg.lip} /></clipPath>
      <clipPath id={id + "-drizzle"}><path d={drizzleOutline} /></clipPath>
      {chipShapes.map(({ outline }, index) => <clipPath key={index} id={id + "-chip-" + index}><path d={outline} /></clipPath>)}
    </defs>

    <ellipse cx="228" cy={cfg.ground + 5} rx={cup ? 129 : 84} ry="18" fill={`url(#${id}-floor)`} />
    <ellipse cx="210" cy={cfg.ground - 1} rx={cup ? 82 : 42} ry="7" fill={`url(#${id}-floor)`} />
    {!cup && <g stroke={`url(#${id}-steel)`} strokeWidth="3.3" fill="none" strokeLinecap="round" aria-hidden>
      <ellipse cx="210" cy="292" rx="30" ry="7" />
      <path d="M180 292 170 338 M210 285 210 330 M240 292 250 338 M170 338 Q210 348 250 338" />
    </g>}

    <image key={base} className="photo-selection" data-base={base} href={vessel} {...cfg.base} preserveAspectRatio="none" />
    <image key={flavor} className="photo-selection" data-scoop={flavor} href={scoop} {...cfg.scoop} preserveAspectRatio="none" />

    <g mask={`url(#${id}-scoop-mask)`}>
      <svg x={cfg.scoop.x} y={cfg.scoop.y} width={cfg.scoop.width} height={cfg.scoop.height} viewBox="0 0 100 100" preserveAspectRatio="none">
        {toppings.includes("strawberry-sauce") && <svg data-topping="strawberry-sauce" x="7" y="13" width="86" height="76"
          viewBox="175 15 1185 1005" preserveAspectRatio="none">
          <image href={assetRoot + "strawberry-drizzle.webp"} width="1536" height="1024" clipPath={`url(#${id}-drizzle)`} />
        </svg>}
        {toppings.includes("chocolate-sauce") && <image data-topping="chocolate-sauce" href={assetRoot + "sauce-chocolate.webp"}
          x="12" y="19" width="77" height="59" preserveAspectRatio="none" />}
        {toppings.includes("pieces") && <image data-topping="pieces" href={assetRoot + "topping-cookie.webp"}
          x="18" y="18" width="67" height="50" preserveAspectRatio="xMidYMid meet" />}
        {toppings.includes("sprinkles") && <g data-topping="sprinkles" className="photo-builder-chips">
          {pieces.map(([x, y, size, rotate], index) => {
            const variant = index % chipShapes.length;
            return <g key={x + ":" + y} transform={`rotate(${rotate} ${x} ${y})`}>
              <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox={chipShapes[variant].box}>
                <image href={assetRoot + "chocolate-chips.webp"} width="1536" height="1024" clipPath={`url(#${id}-chip-${variant})`} />
              </svg>
            </g>;
          })}
        </g>}
      </svg>
      <path d={cfg.contact} fill="none" stroke="#4d2c1e" strokeOpacity=".28" strokeWidth="7"
        filter={`url(#${id}-contact-shadow)`} />
    </g>

    {/* Repaint the photographed front rim over the lower edge of the scoop. */}
    <image key={base} className="photo-selection" data-photo-lip={base} href={vessel} {...cfg.base} preserveAspectRatio="none" clipPath={`url(#${id}-front-lip)`} />
    {!cup && <path d="M181 293Q209 306 239 293" fill="none" stroke={`url(#${id}-steel)`} strokeWidth="3.3" strokeLinecap="round" aria-hidden />}
  </svg>;
}
