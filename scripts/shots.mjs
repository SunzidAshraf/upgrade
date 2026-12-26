// Takes pictures of the demo on many devices. Run: node scripts/shots.mjs <folder> <name filter>
import { webkit, chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [out, filter = "."] = process.argv.slice(2);
const D = { iphonese: [320, 568], iphone: [393, 852], iphoneland: [852, 393], ipadmini: [744, 1133], ipadair: [820, 1180], ipadland: [1180, 820], fold: [673, 841], desktop: [1440, 900], wide: [2200, 1200] };
const R = process.env.ROUTES?.split(",") ?? ["today", "papers", "paper-p1", "groups", "group-g2", "thesis", "week", "grades", "more", "tuition"];
mkdirSync(out, { recursive: true });
const run = async (name, [width, height]) => {
  const b = await (/iph|ipad/.test(name) ? webkit.launch() : chromium.launch({ channel: "chrome" }));
  const touch = !/desktop|wide/.test(name);
  const p = await (await b.newContext({ viewport: { width, height }, hasTouch: touch, colorScheme: process.env.DARK ? "dark" : "light" })).newPage();
  await p.clock.setFixedTime(new Date(2027, 1, 8, 14, 0));
  await p.goto("http://localhost:4180/"); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}-welcome.png` });
  await p.getByRole("button", { name: "Try it with made-up data" }).click();
  for (const r of R) { await p.evaluate((r) => { location.hash = r; }, r); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${name}-${r}.png` }); }
  await p.evaluate(() => { location.hash = "today"; }); await p.waitForTimeout(300);
  await p.locator("nav .add").click(); await p.locator(".pick button").nth(1).click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}-form.png` });
  await b.close();
};
await Promise.all(Object.entries(D).filter(([n]) => new RegExp(filter).test(n)).map(([n, s]) => run(n, s)));
