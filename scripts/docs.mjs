// Pictures for the README, taken from the demo. Needs: npm run preview
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { routinePdf } from "../e2e/routine.ts";
mkdirSync("docs", { recursive: true });
const shot = async (engine, file, route, width, height, opt = {}) => {
  const b = await engine.launch(engine === chromium ? { channel: "chrome" } : {});
  const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce", colorScheme: opt.dark ? "dark" : "light" })).newPage();
  await p.clock.setFixedTime(new Date(2027, 1, 8, 14, 0));
  await p.goto("http://localhost:4180/");
  await p.getByRole("button", { name: "Try it with made-up data" }).click();
  await p.locator("main h1").waitFor();
  await p.evaluate((r) => { location.hash = r; }, route);
  await p.waitForTimeout(400);
  if (opt.tap) await p.locator("main h2", { hasText: opt.tap }).first().click();
  if (opt.type) await p.getByRole("searchbox").fill(opt.type);
  if (opt.show) await p.locator(opt.show).evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 24));
  if (opt.pdf) { await p.locator("#routine").setInputFiles(routinePdf(14)); for (const n of [1, 7]) await p.getByRole("dialog").getByRole("checkbox").nth(n).click(); await p.getByRole("dialog").evaluate((d) => { d.scrollTop = 0; }); }
  await p.mouse.move(0, 0);
  await p.waitForTimeout(500);
  await p.addStyleTag({ content: ".demo{display:none!important}" });
  await p.screenshot({ path: `docs/${file}.png` });
  await b.close();
};
await Promise.all([
  shot(chromium, "laptop", "today", 1360, 800),
  shot(webkit, "tablet", "group-g2", 820, 760),
  shot(webkit, "phone-today", "today", 390, 800),
  shot(webkit, "phone-paper", "paper-p1", 390, 800),
  shot(webkit, "phone-marks", "grades", 390, 800, { dark: true, tap: "CSE711" }),
  shot(webkit, "phone-routine", "week", 390, 800, { pdf: true }),
  shot(webkit, "phone-scores", "thesis", 390, 800, { show: ".sec:has(.plot)" }),
  shot(webkit, "phone-planner", "planner", 390, 800, { show: ".sec:has(#want)" }),
  shot(webkit, "phone-degree", "degree", 390, 800),
  shot(webkit, "phone-search", "search", 390, 800, { type: "label" }),
  shot(webkit, "phone-reading", "reading", 390, 800, { dark: true }),
]);
