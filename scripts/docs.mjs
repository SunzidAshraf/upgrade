// Pictures for the README, taken from the demo. Needs: npm run preview
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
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
]);
