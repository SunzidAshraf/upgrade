// Draws every web and Android icon from the one logo. Run with: node scripts/icons.mjs
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
const BLUE = "#2457c5", PATH = "M5 5v8a5.5 5.5 0 0 0 11 0V4M12 8l4-4 4 4";
const res = "android/app/src/main/res", b = await chromium.launch({ channel: "chrome" }), p = await b.newPage();
const svg = (n, { bg = "", scale = 0.6, ink = "#fff", round = 0 }) => {
  const s = n * scale; // the logo spans 5-20 by 4-18.5 in its 24 box, so centre on that
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}">${bg && `<rect width="${n}" height="${n}" rx="${n * round}" fill="${bg}"/>`}<g transform="translate(${n / 2} ${n / 2}) scale(${s / 18}) translate(-12.5 -11.1)" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${PATH}"/></g></svg>`;
};
const draw = async (file, n, o) => {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(n, o)}`);
  await p.screenshot({ path: file, omitBackground: true });
};
mkdirSync("public", { recursive: true });
for (const n of [192, 512]) { await draw(`public/icon-${n}.png`, n, { bg: BLUE, round: 0.24 }); await draw(`public/icon-mask-${n}.png`, n, { bg: BLUE, scale: 0.46 }); }
// iPhones round the corners themselves, so this one is a full square.
await draw("public/apple-touch-icon.png", 180, { bg: BLUE, scale: 0.56 });
if (existsSync(res)) {
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const m = `${res}/mipmap-${d}`; mkdirSync(m, { recursive: true });
    await draw(`${m}/ic_launcher.png`, 48 * k, { bg: BLUE, round: 0.24 });
    await draw(`${m}/ic_launcher_round.png`, 48 * k, { bg: BLUE, round: 0.5, scale: 0.52 });
    await draw(`${m}/ic_launcher_foreground.png`, 108 * k, { scale: 0.36 });
    mkdirSync(`${res}/drawable-${d}`, { recursive: true });
    await draw(`${res}/drawable-${d}/ic_stat_upgrade.png`, 24 * k, { scale: 0.86 });
  }
  writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BLUE}</color>\n</resources>\n`);
}
await b.close();
