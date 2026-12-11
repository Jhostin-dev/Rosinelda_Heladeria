import type { ScoopArt, ToppingArt } from "./visuals";

export const scoopPalettes = {
  vanilla: { glint: "#ffface", light: "#fff0ae", mid: "#efce77", shade: "#d69e54", deep: "#8f522d", fleck: "#92572e" },
  chocolate: { glint: "#edbf91", light: "#c18960", mid: "#a46141", shade: "#783b29", deep: "#482019", fleck: "#542d20" },
  strawberry: { glint: "#ffe0e0", light: "#ffb6bd", mid: "#ef8596", shade: "#cd536e", deep: "#992d4b", fleck: "#ad3f57" },
  cookies: { glint: "#fff8e7", light: "#f5e6cf", mid: "#dfccb4", shade: "#bda38a", deep: "#82654f", fleck: "#594136" },
} as const;

const scoopOutline = "M104 165C98 146 101 117 111 99c6-10 10-19 20-26 12-9 15-14 29-15 12-5 22-5 34-2 15 0 25 8 33 14 12 7 18 14 22 26 9 10 13 22 14 38 4 11 5 24 2 34 7 4 12 10 8 18-2 6-9 8-19 8-7 9-18 10-31 9-12 9-27 7-39 4-12 5-24 5-38-2-13 2-24 1-32-6-10 0-19-6-21-13-3-9 4-16 11-21Z";

const texture = [
  "M117 126q3-10 9-13", "M130 86q7-8 16-10", "M156 68q8-3 18-3", "M192 70q11 1 17 7",
  "M215 82q7 2 12 11", "M231 102q7 5 9 13", "M241 124q4 9 2 19", "M237 154q6 5 4 12",
  "M147 88q8-8 17-9", "M177 86q8-2 17 3", "M136 104q6-6 15-7", "M153 116q5-4 12-4",
  "M180 105q8-3 14-1", "M200 115q7 0 12 6", "M218 142q8 2 11 10", "M131 131q6-5 13-4",
  "M114 147q4-6 11-7", "M144 151q9-4 17 1", "M165 140q7-4 13-1", "M191 137q8 1 14 7",
  "M171 166q9-3 16 1", "M197 174q7-4 13-1", "M124 173q6-2 11 1", "M148 181q6 3 12 3",
  "M217 181q12 1 18-4", "M244 183q7 4 13-2", "M109 184q7 5 14 4", "M171 194q8 3 17 1",
];

const specks = [[128,108],[154,80],[173,103],[197,92],[220,103],[234,126],[206,152],[219,161],[195,186],[182,157],[156,170],[134,158],[111,174],[253,177],[151,137],[164,126],[181,121],[231,186],[119,154],[213,132]];

export function ScoopSvg({ id, flavor }: { id: string; flavor: ScoopArt }) {
  const colors = scoopPalettes[flavor];
  return <g data-scoop={flavor} className="ice-layer">
    <defs>
      <radialGradient id={id + "-scoop"} cx="35%" cy="28%" r="82%">
        <stop stopColor={colors.glint} />
        <stop offset=".34" stopColor={colors.light} />
        <stop offset=".68" stopColor={colors.mid} />
        <stop offset=".88" stopColor={colors.shade} />
        <stop offset="1" stopColor={colors.deep} />
      </radialGradient>
      <linearGradient id={id + "-crease"} x1="0" y1="0" x2=".2" y2="1">
        <stop stopColor={colors.mid} stopOpacity="0" />
        <stop offset="1" stopColor={colors.deep} stopOpacity=".68" />
      </linearGradient>
      <clipPath id={id + "-scoop-clip"}><path d={scoopOutline} /></clipPath>
    </defs>
    <path d={scoopOutline} fill={`url(#${id}-scoop)`} stroke={colors.deep} strokeOpacity=".16" />
    <g clipPath={`url(#${id}-scoop-clip)`}>
      <path d="M87 176c29-23 42-31 71-34 39-6 76 4 104-25 16 23 17 66 14 94H93Z" fill={colors.shade} opacity=".12" />
      <path d="M94 177c17-11 26 4 39 0 19-6 24 12 44 8 20-7 28 2 43-5 23-11 31-2 55-14l10 58H86Z" fill={`url(#${id}-crease)`} />
      {texture.map((path, index) => <path key={path} d={path} fill="none" stroke={index % 3 ? colors.glint : colors.deep}
        opacity={index % 3 ? ".44" : ".24"} strokeWidth={index % 5 ? "1.9" : "3"} strokeLinecap="round" />)}
      {specks.map(([x, y], index) => <ellipse key={x + ":" + y} cx={x} cy={y} rx={flavor === "cookies" ? (index % 3 + 1) : .9 + index % 3 * .35}
        ry={flavor === "cookies" ? 1.3 + index % 3 * .55 : .65 + index % 3 * .22} opacity={flavor === "cookies" ? ".72" : ".32"} fill={colors.fleck} />)}
      <path d="M126 115c13-22 36-33 63-32" fill="none" stroke="#fff" strokeWidth="7" opacity=".17" strokeLinecap="round" />
    </g>
  </g>;
}

const coneOutline = "M108 182c0-8 146-8 146 0l-63 144c-4 9-13 10-17 0Z";
const waffleLines = Array.from({ length: 14 }, (_, index) => 91 + index * 16);

export function ConeBaseSvg({ id }: { id: string }) {
  return <g data-base="cone" className="ice-layer">
    <defs>
      <linearGradient id={id + "-biscuit"}>
        <stop stopColor="#9d4a20" /><stop offset=".23" stopColor="#e7a350" />
        <stop offset=".42" stopColor="#f8c77c" /><stop offset=".7" stopColor="#d88b42" /><stop offset="1" stopColor="#924420" />
      </linearGradient>
      <clipPath id={id + "-cone-clip"}><path d={coneOutline} /></clipPath>
    </defs>
    <path d={coneOutline} fill={`url(#${id}-biscuit)`} stroke="#93441f" strokeWidth="1.5" />
    <g clipPath={`url(#${id}-cone-clip)`} fill="none" strokeLinecap="round">
      {waffleLines.map((x) => <g key={x}>
        <path d={`M${x - 130} 177l124 160 M${x} 174l-123 161`} stroke="#963f1b" strokeWidth="4" opacity=".33" />
        <path d={`M${x - 127} 177l124 160 M${x + 3} 174l-123 161`} stroke="#ffe2a0" strokeWidth="1.6" opacity=".53" />
      </g>)}
      <path d="M122 205l57 115" stroke="#fff3c7" opacity=".3" strokeWidth="4" />
    </g>
    <ellipse cx="181" cy="183" rx="73" ry="12" fill="#88421f" />
    <path d="M110 186c21 14 116 14 142 0" fill="none" stroke="#efb56c" strokeWidth="4" strokeLinecap="round" />
  </g>;
}

export function CupBaseSvg({ id }: { id: string }) {
  return <g data-base="cup" className="ice-layer">
    <defs>
      <linearGradient id={id + "-glass"}>
        <stop stopColor="#a76572" stopOpacity=".78" /><stop offset=".16" stopColor="#f9cbd2" stopOpacity=".56" />
        <stop offset=".36" stopColor="#fff9eb" stopOpacity=".85" /><stop offset=".59" stopColor="#f4babd" stopOpacity=".61" />
        <stop offset=".85" stopColor="#c6808d" stopOpacity=".72" /><stop offset=".96" stopColor="#985b71" stopOpacity=".8" />
        <stop offset="1" stopColor="#fff4f0" stopOpacity=".65" />
      </linearGradient>
      <linearGradient id={id + "-cup-liquid"} x2=".3" y2="1">
        <stop stopColor="#fbd3cc" stopOpacity=".53" /><stop offset="1" stopColor="#fce9de" stopOpacity=".08" />
      </linearGradient>
    </defs>
    <path d="M173 264h15c-4 19-3 25 7 34 8 7 23 5 30 10 9 8-12 12-44 12s-54-4-46-12c6-5 20-4 28-10 11-8 13-15 10-34Z"
      fill={`url(#${id}-glass)`} stroke="#b77b83" strokeWidth="1.5" />
    <path d="M98 184c8 45 34 87 82 88 48 0 76-43 83-88Z" fill={`url(#${id}-glass)`} stroke="#b77e89" strokeWidth="1.6" />
    <path d="M111 198c19 47 40 63 69 65 31-1 52-18 69-65-37 12-101 13-138 0Z" fill={`url(#${id}-cup-liquid)`} />
    <path d="M119 207c10 29 22 41 39 51m-23-46c10 24 18 34 31 43m-11-42c7 22 13 34 19 47m55-52c-10 25-21 38-34 48m-18-44 3 50m20-50c-2 17-6 31-12 46"
      fill="none" stroke="#fff7f2" strokeOpacity=".7" strokeWidth="2.7" strokeLinecap="round" />
    <ellipse cx="181" cy="185" rx="83" ry="18" fill="#7c4d59" fillOpacity=".6" stroke="#fce5df" strokeWidth="2.5" />
    <path d="M145 309c10 4 24 5 38 4" stroke="#fff8f0" strokeWidth="2" opacity=".8" fill="none" strokeLinecap="round" />
  </g>;
}

export function BaseRimSvg({ cup }: { cup: boolean }) {
  return cup
    ? <g><path d="M98 185c15 26 145 25 165 0" stroke="#dfaaaf" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M99 184c16 22 146 22 162 0" stroke="#fff9ef" strokeOpacity=".87" strokeWidth="2.2" fill="none" strokeLinecap="round" /></g>
    : <path d="M110 187c18 15 123 16 141 0" fill="none" stroke="#f1bb70" strokeWidth="3.8" strokeLinecap="round" />;
}

const sprinkles = [
  [131,101,-28],[151,81,38],[175,73,-14],[203,83,34],[224,94,-27],[237,114,42],[118,132,57],
  [145,115,-41],[163,103,14],[187,106,64],[210,116,-24],[229,138,33],[132,150,-22],[154,136,-66],
  [181,132,53],[195,153,-32],[218,157,21],[246,151,-41],[164,162,36],
];
const sprinkleColors = ["#e4446b", "#a55fa4", "#f3a82c", "#438f82", "#f7ecba", "#ba3948"];

function SprinklesToppingSvg() {
  return <g fill="none" strokeLinecap="round">
    {sprinkles.map(([x, y, angle], index) => <g key={x + ":" + y} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d="M-3 1h7" stroke="#5a2832" opacity=".26" strokeWidth="4.8" />
      <path d="M-3 0h6" stroke={sprinkleColors[index % sprinkleColors.length]} strokeWidth="3.4" />
      <path d="M-2 -.6h3" stroke="#fff" opacity=".54" strokeWidth=".85" />
    </g>)}
  </g>;
}

function SauceSvg({ chocolate }: { chocolate: boolean }) {
  const drizzle = "M130 86c11-9 31-17 48-18 11 0 24 4 16 11-13 10-43 7-61 16-6 3 1 9 20 8 26-2 45-12 62-10 12 1 21 6 14 13-10 9-35 12-58 15-12 1-20 8-9 12 20 6 59-14 74-7 15 7-2 16-23 20-9 2-21 5-19 12 2 9 17 3 25 2";
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={drizzle} stroke={chocolate ? "#341419" : "#881532"} strokeWidth="9" opacity=".55" transform="translate(0 2)" />
    <path d={drizzle} stroke={chocolate ? "#633024" : "#c92553"} strokeWidth="7" />
    <path d={drizzle} stroke={chocolate ? "#c4835c" : "#ff8d9e"} strokeWidth="1.6" opacity=".73" transform="translate(-1 -.9)" />
  </g>;
}

function PiecesSvg() {
  return <g>
    {sprinkles.filter((_, index) => index % 2 === 0).map(([x, y, angle], index) => <g key={x + ":" + y} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d="m-4-2 5-2 4 3-2 4-5 1Z" fill={index % 2 ? "#9b6747" : "#cf9c66"} stroke="#864d37" strokeWidth=".6" />
      <path d="m-2-2 3-1 2 2" stroke="#ffe4aa" opacity=".7" fill="none" />
    </g>)}
  </g>;
}

export function ToppingSvg({ topping }: { topping: ToppingArt }) {
  return <g data-topping={topping} className="ice-layer">
    {topping === "sprinkles" ? <SprinklesToppingSvg />
      : topping === "pieces" ? <PiecesSvg />
        : <SauceSvg chocolate={topping === "chocolate-sauce"} />}
  </g>;
}
