/** Theme colours. `acc` fills buttons under white text; `ink` is its lighter partner for text in dark mode. */
export const COLOURS = {
  blue: { name: "Blue", acc: "#2457c5", ink: "#9dbcff" },
  sky: { name: "Sky", acc: "#0b689c", ink: "#8dd0f7" },
  teal: { name: "Teal", acc: "#0b6b73", ink: "#7fd3da" },
  green: { name: "Green", acc: "#2a6f41", ink: "#93d8a8" },
  gold: { name: "Gold", acc: "#855a00", ink: "#f0ca7c" },
  rust: { name: "Rust", acc: "#a8401c", ink: "#ffb297" },
  red: { name: "Red", acc: "#b0282f", ink: "#ffb1ae" },
  pink: { name: "Pink", acc: "#a82a6a", ink: "#ffabd1" },
  plum: { name: "Plum", acc: "#6a3a68", ink: "#dcaeda" },
  violet: { name: "Violet", acc: "#5a40c0", ink: "#c4b6ff" },
  slate: { name: "Slate", acc: "#365069", ink: "#a9c6e0" },
  graphite: { name: "Graphite", acc: "#41464d", ink: "#cdd2d8" },
} as const;
export type Accent = keyof typeof COLOURS;
export const ACCENTS = Object.keys(COLOURS) as [Accent, ...Accent[]];

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Mixes `part` (0 to 1) of colour b into colour a. */
export const mix = (a: string, b: string, part: number) => { const [x, y] = [parts(a), parts(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * part).toString(16).padStart(2, "0")).join("")}`; };
/** The logo's shades for one theme colour: dark for the cap and cover, middle and light for the pages. */
export const shades = (acc: string) => ({ "--lg-dark": mix(acc, "#080c1c", 0.62), "--lg-under": mix(acc, "#080c1c", 0.8), "--lg-mid": acc, "--lg-light": mix(acc, "#ffffff", 0.2) });

const line = (d: string, width: number, colour: string) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const TRAIL = "M22 268C22 398 184 414 284 334C338 290 360 226 361 126", TIP = "M326 172L361 118L394 174";
/** The logo: a graduation cap over an open book, with a trail that climbs into an up arrow. `simple` leaves out what is too fine for small sizes. */
export const logoArt = (simple = false) => {
  const w = simple ? 24 : 18, dark = "var(--lg-dark)", mid = "var(--lg-mid)", light = "var(--lg-light)";
  return `<path fill="${dark}" stroke="${dark}" stroke-width="12" stroke-linejoin="round" d="M50 268C98 256 160 262 200 292C240 262 302 256 350 268V344C300 334 240 340 200 366C160 340 100 334 50 344Z"/>`
    + `<path fill="${light}" d="M60 250C108 238 164 248 200 280V350C162 326 108 320 60 330Z"/><path fill="${mid}" d="M340 250C292 238 236 248 200 280V350C238 326 292 320 340 330Z"/>`
    + (simple ? "" : line("M80 270C115 264 152 272 182 294M80 294C115 288 152 296 182 318M320 270C285 264 248 272 218 294M320 294C285 288 248 296 218 318", 9, "#fff"))
    + `<g transform="translate(166 146) scale(1.24)"><path fill="var(--lg-under)" d="M-62 8V44C-36 64 36 64 62 44V8L0 36Z"/><path fill="${dark}" stroke="${dark}" stroke-width="8" stroke-linejoin="round" d="M0-44L112 0L0 44L-112 0Z"/>`
    + (simple ? "" : line("M-84 0L0-33L40-17", 5, light))
    + `${line("M0 0L88 12V48", simple ? 10 : 7, "#ffab2e")}<path fill="#ffab2e" d="M80 44H96L101 82Q88 90 75 82Z"/><path fill="#ef8a12" d="M80 44H96V54H80Z"/></g>`
    + line(TRAIL, w + 15, "#fff") + line(TIP, w + 15, "#fff") + line(TRAIL, w, "#ffab2e") + line(TIP, w, "#ffab2e");
};
/** A square around the drawing. */
export const LOGO_BOX = "8 24 400 400";
/** A complete picture of the logo on its white tile, for the browser tab and the app icons. */
export const logoFile = (acc: string, size = 192, { fill = 0.9, round = 0.24, tile = "#ffffff", simple = false } = {}) => {
  const art = Object.entries(shades(acc)).reduce((s, [k, v]) => s.replaceAll(`var(${k})`, v), logoArt(simple)), s = size * fill, at = (size - s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${tile && `<rect width="${size}" height="${size}" rx="${size * round}" fill="${tile}"/>`}<svg x="${at}" y="${at}" width="${s}" height="${s}" viewBox="${LOGO_BOX}">${art}</svg></svg>`;
};
