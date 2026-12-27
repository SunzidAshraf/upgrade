// Draws every web and Android icon from the logo in src/theme.ts. Run with: node scripts/icons.mjs
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { COLOURS, LOGO_BOX, logoArt, logoFile } from "../src/theme.ts";
const BLUE = COLOURS.blue.acc, res = "android/app/src/main/res", b = await chromium.launch({ channel: "chrome" }), p = await b.newPage();
const draw = async (file, n, svg) => {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
  await p.screenshot({ path: file, omitBackground: true });
};
const icon = (file, n, o) => draw(file, n, logoFile(BLUE, n, o));
// One colour for Android's themed icons: the shapes are solid and the white outlines are cut out.
const mono = (n, fill) => {
  const s = n * fill, art = logoArt(true).replaceAll("#ffab2e", "#fff").replaceAll("#ef8a12", "#fff").replaceAll('stroke="#fff" stroke-width="39"', 'stroke="#000" stroke-width="39"').replace(/var\(--lg-(dark|under|mid|light)\)/g, "#fff");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${n}" height="${n}"><svg x="${(n - s) / 2}" y="${(n - s) / 2}" width="${s}" height="${s}" viewBox="${LOGO_BOX}">${art}<path d="M200 286V352" stroke="#000" stroke-width="9"/></svg></mask><rect width="${n}" height="${n}" fill="#fff" mask="url(#m)"/></svg>`;
};
// Beside a notification there is only room for the logo's climbing arrow.
const arrow = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><g transform="translate(${n / 2} ${n / 2}) scale(${n / 25.5}) translate(-12.1 -11.4)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1.4 12.3C1.4 19.8 10.8 20.8 16.6 16.1C19.7 13.6 21.0 9.9 21.1 4.1M19.0 6.7L21.1 3.6L23.0 6.8"/></g></svg>`;
mkdirSync("public", { recursive: true });
// Maskable icons keep the drawing inside the circle a phone may cut out.
for (const n of [192, 512]) { await icon(`public/icon-${n}.png`, n); await icon(`public/icon-mask-${n}.png`, n, { round: 0, fill: 0.73 }); }
// iPhones round the corners themselves, so this one is a full square.
await icon("public/apple-touch-icon.png", 180, { round: 0, fill: 0.88 });
if (existsSync(res)) {
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const m = `${res}/mipmap-${d}`; mkdirSync(m, { recursive: true });
    await icon(`${m}/ic_launcher.png`, 48 * k);
    await icon(`${m}/ic_launcher_round.png`, 48 * k, { round: 0.5, fill: 0.8 });
    await icon(`${m}/ic_launcher_foreground.png`, 108 * k, { tile: "", fill: 0.58 });
    await draw(`${m}/ic_launcher_mono.png`, 108 * k, mono(108 * k, 0.56));
    mkdirSync(`${res}/drawable-${d}`, { recursive: true });
    await draw(`${res}/drawable-${d}/ic_stat_upgrade.png`, 24 * k, arrow(24 * k));
  }
  writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#ffffff</color>\n</resources>\n`);
}
await b.close();
