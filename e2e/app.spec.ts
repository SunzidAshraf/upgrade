import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { routinePdf } from "./routine";

// Monday 8 February 2027, 2:00 PM. Only the date is fixed; timers still run.
const NOW = new Date(2027, 1, 8, 14, 0);
const errors = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("pageerror", (e) => list.push(String(e)));
  page.on("console", (m) => m.type() === "error" && list.push(m.text()));
  await page.clock.setFixedTime(NOW);
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

// Safari's engine writes slowly on Windows. A real hang still fails, because “Try again” replaces the logo after 8 seconds.
const opened = (page: Page) => expect(page.getByRole("heading", { name: "Monday, 8 February" })).toBeVisible({ timeout: 12000 });
const demo = async (page: Page) => { await page.goto("/"); await page.getByRole("button", { name: "Try it with made-up data" }).click(); await opened(page); };
const personal = async (page: Page, who = "Master’s or research") => { await page.goto("/"); await page.getByRole("button", { name: "Start" }).click(); await page.getByRole("button", { name: who }).click(); await opened(page); };
const show = async (page: Page, route: string) => { await page.evaluate((r) => { location.hash = r; }, route); await page.waitForFunction((r) => location.hash === `#${r}`, route); };
const add = async (page: Page, what: string) => { await page.locator("nav .add").click(); await page.locator(".pick button", { hasText: what }).click(); };
const dialog = (page: Page) => page.getByRole("dialog");
const save = async (page: Page) => { await dialog(page).getByRole("button", { name: "Save", exact: true }).click(); await expect(dialog(page)).toBeHidden(); };
const ROUTES = ["today", "upcoming", "papers", "paper-p1", "paper-p3", "groups", "group-g1", "group-g2", "thesis", "reading", "reading-p1", "degree", "search", "week", "assignments", "exams", "grades", "more", "tuition", "calendar", "planner", "review", "sections", "look", "reminders", "backup", "install", "paper-gone"];

// Small iPhone, Android, iPhone, sideways iPhone, unfolded phone, iPad mini, iPad, sideways iPad, laptop
for (const [w, h] of [[320, 568], [360, 740], [393, 852], [852, 393], [673, 841], [744, 1133], [820, 1180], [1180, 820], [1440, 900]])
  for (const colorScheme of ["light", "dark"] as const)
    test(`every screen fits at ${w}x${h} in ${colorScheme}`, async ({ browser }) => {
      test.slow(); // It opens every screen and most panels.
      const page = await (await browser.newContext({ viewport: { width: w, height: h }, colorScheme, reducedMotion: "reduce", baseURL: "http://localhost:4180" })).newPage();
      const bad: string[] = [];
      page.on("pageerror", (e) => bad.push(String(e)));
      await page.clock.setFixedTime(NOW);
      await demo(page);
      const id = await page.evaluate(() => new Promise<string>((ok) => { const r = indexedDB.open("upgrade-demo"); r.onsuccess = () => { const q = r.result.transaction("courses").objectStore("courses").getAllKeys(); q.onsuccess = () => { r.result.close(); ok(String(q.result[0])); }; }; }));
      for (const r of [...ROUTES, `course-${id}`]) {
        await show(page, r);
        await expect(page.locator("main h1")).toBeVisible();
        bad.push(...(await page.evaluate((r) => {
          const out: string[] = [], W = document.documentElement.clientWidth;
          if (document.documentElement.scrollWidth > W) out.push(`${r}: page is wider than the screen`);
          for (const e of document.querySelectorAll<HTMLElement>("main button,main select,main input:not([type=range]),main a,nav button")) {
            const b = e.getBoundingClientRect();
            if (!b.width) continue;
            if (b.height < 40 || b.width < 40) out.push(`${r}: small target “${(e.getAttribute("aria-label") ?? e.innerText).slice(0, 30)}” ${Math.round(b.width)}x${Math.round(b.height)}`);
            if (b.right > W + 1) out.push(`${r}: cut off “${e.innerText.slice(0, 30)}”`);
          }
          for (const e of document.querySelectorAll<HTMLElement>("main h1,main h2,main h3,main small,main p,main .btn,main .chip,nav button")) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") out.push(`${r}: clipped “${e.innerText.slice(0, 30)}”`);
          return out;
        }, r)));
      }
      // The Save button of the longest form is on screen without scrolling.
      await show(page, "group-g2");
      await page.getByRole("button", { name: "Finish meeting" }).click();
      const box = (await dialog(page).getByRole("button", { name: "Save", exact: true }).boundingBox())!;
      if (box.y + box.height > h) bad.push(`Save button is below the screen: ${Math.round(box.y + box.height)} of ${h}`);
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      // The “Undo” message must not cover the last button once you scroll down.
      await show(page, "group-g2");
      await page.getByRole("checkbox", { name: "Make the results table" }).click();
      await expect(page.locator("#toast")).toBeVisible();
      const gap = await page.evaluate(() => { scrollTo(0, document.body.scrollHeight); const b = [...document.querySelectorAll("main button")].pop()!.getBoundingClientRect(); return document.querySelector("#toast")!.getBoundingClientRect().top - b.bottom; });
      if (gap < 0) bad.push(`the message covers the last button by ${-gap}px`);
      await page.getByRole("checkbox", { name: "Make the results table" }).click();
      // Every panel of the newer features fits, and its last button is on screen.
      const panel = async (route: string, open: () => Promise<void>, last: string) => {
        await show(page, route); await open();
        const b = (await dialog(page).getByRole("button", { name: last, exact: true }).boundingBox())!;
        if (b.y + b.height > h + 1 || b.y < 0) bad.push(`${last} is off the screen in ${route}`);
        bad.push(...(await dialog(page).evaluate((e, r) => [...(e.scrollWidth > e.clientWidth ? [`${r}: panel too wide`] : []), ...[...e.querySelectorAll<HTMLElement>("button,input,select")].filter((b) => b.getBoundingClientRect().height < 40 || b.scrollWidth > b.clientWidth + 1 && b.tagName === "BUTTON").map((b) => `${r}: small or cut off “${b.innerText || b.id}”`)], route)));
        await page.keyboard.press("Escape"); await expect(dialog(page)).toBeHidden();
      };
      const press = (name: string | RegExp) => () => page.locator("main").getByRole("button", { name }).first().click();
      await panel("planner", press("Use this plan"), "Save");
      await panel("planner", press("Add"), "Save");
      await panel("group-g2", press("Report who did what"), "Save page");
      await panel("group-g2", async () => { await press("Change")(); await dialog(page).getByRole("button", { name: /Find a time/ }).click(); }, "Save");
      await panel("thesis", press("Table for thesis"), "Copy table");
      await panel("thesis", press("Compare two"), "Close");
      await panel("exams", async () => { await page.getByRole("heading", { name: "CSE754 Midterm" }).click(); await dialog(page).getByRole("button", { name: /Plan the work/ }).click(); }, "Add 3 tasks");
      await panel("degree", press("Add courses to the plan"), "Add");
      await panel("degree", press("Edit"), "Save");
      await panel("degree", async () => { await page.getByRole("heading", { name: "CSE752" }).click(); }, "Save");
      await panel("reading", press("Add paper to read"), "Save");
      await panel("reading", press("Add from BibTeX"), "Add");
      await panel("reading", press("Make a table"), "Copy table");
      // The search page with results in it.
      await show(page, "search"); await page.getByRole("searchbox").fill("e");
      await expect(page.locator(".found .row").first()).toBeVisible();
      if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) bad.push("search results are wider than the screen");
      await show(page, "week");
      await page.locator("#routine").setInputFiles(routinePdf());
      await dialog(page).getByRole("checkbox").first().click();
      const add = (await dialog(page).getByRole("button", { name: "Add 1" }).boundingBox())!;
      if (add.y + add.height > h) bad.push("The Add button of the class list is below the screen");
      bad.push(...(await dialog(page).evaluate((e) => [...(e.scrollWidth > e.clientWidth ? ["the class list is too wide"] : []), ...[...e.querySelectorAll("button,input,select")].filter((b) => b.getBoundingClientRect().height < 40).map((b) => `small target in the class list: ${b.textContent}`)])));
      expect(bad).toEqual([]);
    });
test("follows the theme choice, whatever the device uses", async ({ page }) => {
  await demo(page);
  const back = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await back()).toBe("rgb(246, 246, 244)");
  await show(page, "look");
  await page.getByRole("button", { name: "Dark" }).click();
  await expect.poll(back).toBe("rgb(18, 19, 20)");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "Light" }).click();
  await expect.poll(back).toBe("rgb(246, 246, 244)");
});

test("deleting removes the entry and does not save it back", async ({ page }) => {
  await demo(page);
  await show(page, "calendar");
  await page.getByRole("heading", { name: "Midterm week" }).click();
  await dialog(page).getByRole("button", { name: "Delete date" }).click();
  await expect(page.getByRole("status")).toContainText("Deleted");
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { name: "Midterm week" })).toHaveCount(0);
});

test("today: add, finish, undo, move a late task by hand", async ({ page }) => {
  await personal(page);
  await add(page, "Task");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page)).toBeVisible(); // an empty title is refused
  await dialog(page).getByLabel("What needs doing?").fill("Read two papers");
  await save(page);
  await page.getByRole("checkbox", { name: "Read two papers" }).click();
  await expect(page.getByRole("checkbox", { name: "Read two papers" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("checkbox", { name: "Read two papers" })).toHaveAttribute("aria-checked", "false");
  await add(page, "Meeting");
  await dialog(page).getByLabel("With").selectOption("thesis");
  await dialog(page).getByLabel("Date").fill("2027-02-08");
  await dialog(page).getByLabel("Time").fill("15:20");
  await save(page);
  await expect(page.locator(".next")).toContainText("Next, in 1 h 20 min");
  await expect(page.locator(".next")).toContainText("Thesis meeting");
  // The next day the task stays behind until it is moved.
  await page.clock.setFixedTime(new Date(2027, 1, 9, 8, 0));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tuesday, 9 February" })).toBeVisible();
  await expect(page.getByText("No tasks today.")).toBeVisible();
  await page.getByText("1 unfinished from before").click();
  await dialog(page).getByRole("button", { name: "Move to today" }).click();
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("checkbox", { name: "Read two papers" })).toBeVisible();
});
test("the screen follows the clock without a reload", async ({ page }) => {
  await demo(page);
  await expect(page.locator(".next")).toContainText("in 1 h");
  await page.clock.setFixedTime(new Date(2027, 1, 8, 19, 0));
  await expect(page.locator(".next")).toContainText("Now, until 9:30 PM", { timeout: 9000 });
  await page.clock.setFixedTime(new Date(2027, 1, 9, 0, 1));
  await expect(page.getByRole("heading", { name: "Tuesday, 9 February" })).toBeVisible({ timeout: 9000 });
});
test("finishing a group meeting logs it, carries tasks over and sets the next one", async ({ page }) => {
  await demo(page);
  await show(page, "group-g2");
  await page.getByRole("button", { name: "Finish meeting" }).click();
  await expect(dialog(page)).toContainText("2 unfinished tasks will carry over.");
  await dialog(page).getByLabel("What did you do?").fill("Checked the baseline.");
  await dialog(page).getByLabel("Date").fill("2027-02-16");
  await dialog(page).getByLabel("What will you do next time?").fill("Compare two models.");
  await save(page);
  await expect(page.locator(".next")).toContainText("Tue 16 Feb");
  await expect(page.locator(".next")).toContainText("Compare two models.");
  await expect(page.getByText("Student E. Carried over from last meeting")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Fix the image labels" })).toHaveCount(0);
  await expect(page.getByText("Checked the baseline.")).toContainText("Finished: Fix the image labels.");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("checkbox", { name: "Fix the image labels" })).toBeVisible();
  await expect(page.locator(".next")).toContainText("Today, 3:00 PM");
  await page.getByRole("button", { name: "Make a summary to send" }).click();
  await expect(page.locator("#sum")).toContainText("Train the baseline model (Student D)");
});
test("papers: stage, progress and deletion with undo", async ({ page }) => {
  await demo(page);
  await show(page, "papers");
  await expect(page.getByText("No activity for 34 days")).toBeVisible();
  await page.getByRole("heading", { name: "Low-light object detection" }).click();
  await page.getByRole("button", { name: "Move to writing" }).click();
  await expect(page.locator(".big")).toHaveText("Writing");
  await page.locator("#r-code").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("status")).toContainText("Code at 85%");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog(page).getByRole("button", { name: /Delete this paper/ }).click();
  await expect(page.getByRole("heading", { name: "Trust in AI answers survey" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Low-light object detection" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Low-light object detection" })).toBeVisible();
});
test("marks, CGPA and tuition", async ({ page }) => {
  await personal(page);
  await show(page, "grades");
  await page.getByRole("button", { name: "Add course" }).click();
  await dialog(page).getByLabel("Code").fill("CSE711");
  await save(page);
  await page.getByRole("heading", { name: "CSE711" }).click();
  const mark = async (n: string, o: string, g: string) => { await page.locator("main").getByRole("button", { name: "Add", exact: true }).click(); await dialog(page).getByLabel("Quiz, midterm").fill(n); await dialog(page).getByLabel("Counts for").fill(o); await dialog(page).getByLabel("You got").fill(g); };
  await mark("Quiz", "15", "14"); await save(page);
  await expect(page.locator(".next")).toContainText("Need 89.5% on the rest for an A");
  await mark("Final", "90", ""); await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("That makes 105");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await show(page, "tuition");
  await page.getByRole("button", { name: "Add semester" }).click();
  await dialog(page).getByLabel("Credits").fill("9");
  await dialog(page).getByLabel("Waiver, %").fill("50");
  await dialog(page).getByLabel("Semester fee").fill("4500");
  await save(page);
  await expect(page.locator(".big")).toHaveText("Tk 34,200");
  await page.locator("main").getByRole("button", { name: "Add", exact: true }).click();
  await dialog(page).getByLabel("Amount, Tk").fill("10000");
  await save(page);
  await expect(page.locator(".big")).toHaveText("Tk 24,200");
});
test("hidden sections disappear everywhere and come back", async ({ page }) => {
  await personal(page, "Undergraduate");
  await show(page, "research");
  await expect(page.locator(".seg button")).toHaveText(["Papers", "Thesis", "Reading"]);
  await show(page, "sections");
  await expect(page.getByRole("switch", { name: "Assignments" })).toBeVisible();
  // Two taps at the same moment: neither may be lost.
  await page.evaluate(() => { for (const n of ["Research groups", "Assignments"]) [...document.querySelectorAll<HTMLElement>("[role=switch]")].find((e) => e.innerText === n)!.click(); });
  await show(page, "research");
  await expect(page.locator(".seg button")).toHaveText(["Papers", "Groups", "Thesis", "Reading"]);
  await page.locator("nav .add").click();
  await expect(page.locator(".pick button")).toHaveText(["Task", "Meeting", "Exam"]);
});
test("backup moves everything to another browser; bad files change nothing", async ({ page, browser }) => {
  await personal(page);
  await add(page, "Assignment");
  await dialog(page).getByLabel("Course and assignment").fill("CSE754 report");
  await save(page);
  await show(page, "backup");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save a backup file" }).click()]);
  await dialog(page).getByRole("button", { name: "Yes, it saved" }).click();
  await expect(page.getByRole("heading", { name: "Backed up today" })).toBeVisible();
  const json = readFileSync((await file.path())!, "utf8");
  const other = await (await browser.newContext({ baseURL: "http://localhost:4180" })).newPage();
  await other.clock.setFixedTime(NOW);
  await personal(other);
  await show(other, "backup");
  const load = (text: string) => other.locator("#restore").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await load("not a backup");
  await expect(other.getByRole("status")).toContainText("isn’t a backup file");
  await load(json);
  await dialog(other).getByRole("button", { name: "Restore" }).click();
  await expect(other.getByText("Save the copy from before the last restore")).toBeVisible();
  await show(other, "assignments");
  await expect(other.getByRole("heading", { name: "CSE754 report" })).toBeVisible();
});
test("works offline after the first visit, and keeps the demo apart", async ({ page, context }) => {
  await personal(page);
  await add(page, "Task");
  await dialog(page).getByLabel("What needs doing?").fill("Mine");
  await save(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Mine" })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.load('16px "Figtree Variable"', "A").then((f) => f.length > 0))).toBe(true);
  await page.evaluate(() => localStorage.removeItem("upgrade-mode"));
  await demo(page);
  await expect(page.getByRole("checkbox", { name: "Mine" })).toHaveCount(0);
  await show(page, "more");
  await page.getByRole("button", { name: "Leave the demo" }).click();
  await personal(page);
  await expect(page.getByRole("checkbox", { name: "Mine" })).toBeVisible();
});
test("adds classes from a routine PDF, warns about clashes, and can undo", async ({ page }) => {
  await personal(page);
  await show(page, "week");
  await page.locator("#routine").setInputFiles({ name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByRole("status")).toContainText("could not be read");
  await page.locator("#routine").setInputFiles(routinePdf());
  await expect(dialog(page).getByRole("checkbox")).toHaveCount(30);
  await expect(dialog(page).getByRole("heading", { name: "Which are yours?" })).toBeFocused();
  await dialog(page).getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("Tick the classes");
  await dialog(page).getByLabel("Find a course").fill("monday");
  await expect(dialog(page).getByRole("checkbox")).toHaveCount(5);
  await dialog(page).getByRole("checkbox", { name: /^TST702 Generative Machine Learning/ }).click();
  await dialog(page).getByRole("checkbox", { name: /^TST708/ }).click();
  await expect(dialog(page).getByText("Same time as TST702 Generative Machine Learning")).toBeVisible();
  await dialog(page).getByRole("checkbox", { name: /^TST708/ }).click();
  await dialog(page).getByLabel("Find a course").fill("TST703");
  await dialog(page).getByRole("checkbox").click();
  await dialog(page).getByLabel("Each class lasts").selectOption("80");
  await dialog(page).getByRole("button", { name: "Add 2" }).click();
  await expect(page.getByRole("button", { name: /6:30 PM.*TST702 Generative Machine Learning.*Until 7:50 PM/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tuesday" })).toBeVisible();
  await page.locator("#routine").setInputFiles(routinePdf());
  await expect(dialog(page).getByRole("checkbox", { name: /TST702.*Already in your week/ })).toBeDisabled();
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Your week is empty.")).toBeVisible();
});
test("makes a calendar file", async ({ page }) => {
  await demo(page);
  await show(page, "reminders");
  await page.getByRole("button", { name: "Add to your calendar" }).click();
  await expect(dialog(page).getByLabel("Classes repeat until")).toHaveValue("2027-05-09");
  await dialog(page).getByLabel("Classes repeat until").fill("2027-05-20");
  const [file] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "Get the file" }).click()]);
  expect(file.suggestedFilename()).toBe("UpGrade-calendar-2027-02-08.ics");
  const text = readFileSync((await file.path())!, "utf8");
  expect(text).toContain("SUMMARY:Exam: CSE711 Quiz 2");
  expect(text).toContain("UNTIL=20270520T235900");
  await expect(dialog(page)).toBeHidden();
});
test("weeks ahead and experiment scores", async ({ page }) => {
  await demo(page);
  await show(page, "upcoming");
  await expect(page.locator(".row", { hasText: "This week" })).toContainText("1 deadline, 2 meetings, 1 exam duty");
  await show(page, "thesis");
  await expect(page.getByRole("img", { name: "Scores of 4 runs. First 71.2, latest 73.8, highest 73.8, lowest 71.2." })).toBeVisible();
  const add = page.locator(".sec", { hasText: "Code and experiments" }).getByRole("button", { name: "Add", exact: true });
  await add.click();
  await dialog(page).getByLabel("What did you try?").fill("Two models together");
  await dialog(page).getByLabel("Main score").fill("75.25");
  await save(page);
  await expect(page.locator(".card", { has: page.locator(".plot") })).toContainText("Latest score, Two models together75.25");
  const box = (await page.locator(".plot").boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 40);
  await expect(page.locator(".card", { has: page.locator(".plot") })).toContainText("Baseline71.2");
});
test("offers a way out when the storage never opens", async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest; });
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with made-up data" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 12000 });
});
test("plans a semester from a routine PDF, starts it, and can undo", async ({ page }) => {
  await personal(page);
  await show(page, "tuition");
  await page.getByRole("button", { name: "Add semester" }).click();
  await dialog(page).getByLabel("Credits").fill("9"); await dialog(page).getByLabel("Waiver, %").fill("50"); await dialog(page).getByLabel("Semester fee").fill("4500");
  await save(page);
  await show(page, "planner");
  await page.locator("#routine").setInputFiles(routinePdf());
  for (const c of ["TST701", "TST702", "TST703", "TST708"]) await dialog(page).getByRole("checkbox", { name: new RegExp(`^${c}`) }).click();
  await dialog(page).getByRole("button", { name: "Add 4" }).dblclick();
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator("main button.row")).toHaveCount(4);
  // TST702 and TST708 are both on Monday, so only two of the four sets of three work.
  await expect(page.getByRole("heading", { name: "2 ways that fit" })).toBeVisible();
  await expect(page.locator(".big")).toHaveText("Tk 34,200");
  await expect(page.locator(".card", { has: page.getByRole("button", { name: "Use this plan" }) }).first().locator("p:nth-child(1)")).toHaveText([/^TST701/, /^TST702/, /^TST703/]);
  await page.getByLabel("Grade you expect").selectOption("B+");
  await expect(page.getByText("CGPA with these grades: 3.30")).toBeVisible();
  await page.getByRole("button", { name: /TST708/ }).click();
  await dialog(page).getByLabel("How sure are you?").selectOption("yes");
  await save(page);
  await expect(page.getByRole("heading", { name: "1 way that fits" })).toBeVisible();
  await page.getByRole("button", { name: "Use this plan" }).click();
  await dialog(page).getByLabel("Semester name").fill("Summer 2027");
  await save(page);
  await expect(page.getByRole("button", { name: /TST708 Made-up Course 8/ })).toBeVisible();
  await show(page, "grades");
  await expect(page.locator("main h2", { hasText: "TST" })).toHaveCount(3);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("main h2", { hasText: "TST" })).toHaveCount(0);
  await show(page, "week");
  await expect(page.getByText("Your week is empty.")).toBeVisible();
});
test("group report counts work, follows a new name, and saves a page", async ({ page }) => {
  await demo(page);
  await show(page, "group-g2");
  await page.getByRole("checkbox", { name: "Make the results table" }).click();
  await page.locator("main").getByRole("button", { name: /Student E\s*e@example.com/ }).click();
  await dialog(page).getByLabel("Name").fill("Student Z");
  await save(page);
  await page.getByRole("button", { name: "Report who did what" }).click();
  await expect(dialog(page).locator(".row", { hasText: /^Student Z/ })).toContainText("2 finished");
  await expect(dialog(page).locator(".row", { hasText: "Make the results table" })).toContainText("Student Z, 8 Feb 2027");
  const [file] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "Save page" }).click()]);
  expect(file.suggestedFilename()).toBe("Group-2-report.html");
  const text = readFileSync((await file.path())!, "utf8");
  expect(text).toContain("Student Z"); expect(text).not.toContain("example.com");
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await page.getByRole("checkbox", { name: "Make the results table" }).click(); // reopened work no longer counts
  await page.getByRole("button", { name: "Report who did what" }).click();
  await expect(dialog(page).locator(".row", { hasText: /^Student Z/ })).toContainText("1 finished, 1 open");
});
test("thesis table and comparing two runs", async ({ page }) => {
  await demo(page);
  await show(page, "thesis");
  await page.getByRole("button", { name: "Table for thesis" }).click();
  await expect(dialog(page).getByLabel("What the score measures")).toHaveValue("Accuracy (%)");
  await expect(page.locator("#tex")).toContainText("\\textbf{Smaller learning rate} & 10 epochs, learning rate 0.0003 & \\textbf{73.8}");
  await dialog(page).getByLabel("Best score is the").selectOption("low");
  await expect(page.locator("#tex")).toContainText("\\textbf{71.2}");
  await dialog(page).getByLabel("For").selectOption("word");
  await expect(dialog(page).locator("table b")).toHaveText(["Baseline", "71.2"]);
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Compare two" }).click();
  await dialog(page).getByLabel("First").selectOption({ index: 0 });
  await dialog(page).getByLabel("Second").selectOption({ index: 2 });
  await expect(dialog(page)).toContainText("71.2 to 72.1");
  await expect(dialog(page).locator(".row")).toHaveText(["batch 32→batch 16"]);
});
test("finds a free time for a meeting and plans the work before an exam", async ({ page }) => {
  await demo(page);
  await show(page, "group-g2");
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await dialog(page).getByRole("button", { name: /Find a time/ }).click();
  const chip = dialog(page).locator(".stages button").nth(2), text = await chip.innerText();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await save(page);
  await expect(page.locator(".next h2")).toHaveText(text);
  await show(page, "exams");
  await page.getByRole("heading", { name: "CSE754 Midterm" }).click();
  await dialog(page).getByRole("button", { name: /Plan the work/ }).click();
  await dialog(page).getByLabel("Steps").fill("Read week 1\nRead week 2");
  await dialog(page).locator("#day-1").fill("2027-03-01");
  await dialog(page).getByRole("button", { name: "Add 2 tasks" }).dblclick();
  await show(page, "upcoming");
  await expect(page.locator(".row", { hasText: "CSE754 Midterm: Read week 2" })).toHaveCount(1);
  await expect(page.locator(".row", { hasText: "CSE754 Midterm: Read week 2" })).toContainText("In 21 days");
});
test("forecast and semester review", async ({ page }) => {
  await demo(page);
  await show(page, "grades");
  await page.locator("main h2", { hasText: "CSE711" }).click();
  await expect(page.locator(".sec", { hasText: "Forecast" })).toContainText(/Likely final mark\s*\d+ to \d+/);
  await show(page, "paper-p1");
  await page.getByRole("button", { name: "Move to writing" }).click();
  await show(page, "review");
  await expect(page.locator(".row", { hasText: "Low-light object detection" })).toContainText("Reading to writing");
  await expect(page.locator(".row", { hasText: "Group tasks finished" })).toContainText("4");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save page" }).click()]);
  expect(file.suggestedFilename()).toBe("This-semester-in-review.html");
});
test("a routine PDF is dropped when you leave the page while it is read", async ({ page }) => {
  await personal(page);
  await show(page, "week");
  await page.locator("#routine").setInputFiles(routinePdf());
  await page.evaluate(() => { location.hash = "planner"; });
  await expect(page.getByRole("heading", { name: "Plan a semester" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(dialog(page)).toBeHidden();
  await page.locator("#routine").setInputFiles(routinePdf());
  await expect(dialog(page).getByRole("heading", { name: "Which might you take?" })).toBeVisible();
});
test("a theme colour changes the logo, the buttons and the tab icon, and is remembered", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await demo(page);
  const cap = page.locator(".brand .logo path").first(), add = page.locator("nav .add"), css = (l: typeof cap, k: string) => l.evaluate((e, k) => getComputedStyle(e).getPropertyValue(k), k);
  const before = [await css(cap, "fill"), await css(add, "background-color"), await page.locator('link[rel="icon"]').getAttribute("href")];
  await show(page, "look");
  await expect(page.locator(".sws button")).toHaveCount(12);
  await page.getByRole("button", { name: "Green" }).click();
  await expect(page.getByRole("button", { name: "Green" })).toHaveAttribute("aria-pressed", "true");
  await expect(add).toHaveCSS("background-color", "rgb(42, 111, 65)");
  const after = [await css(cap, "fill"), await css(add, "background-color"), await page.locator('link[rel="icon"]').getAttribute("href")];
  after.forEach((x, i) => expect(x).not.toBe(before[i]));
  await page.reload();
  await expect(add).toHaveCSS("background-color", "rgb(42, 111, 65)");
  expect(await css(cap, "fill")).toBe(after[0]);
});
test("degree plan: choose, plan, warn, start a semester, undo", async ({ page }) => {
  await personal(page);
  await show(page, "more"); await page.getByRole("button", { name: /Degree plan/ }).click();
  await page.getByRole("button", { name: "Choose your degree" }).click();
  await expect(dialog(page).getByRole("combobox", { name: /^Degree/ })).toHaveValue("ds");
  await save(page);
  await expect(page.locator("main")).toContainText("0 of 36 credits");
  await expect(page.locator("main")).toContainText("You need an A in everything");
  const pick = async (semester: string, codes: string[]) => {
    await page.getByRole("button", { name: /^(Plan courses|Add courses to the plan)$/ }).first().click();
    await dialog(page).getByLabel("Semester").selectOption(semester);
    for (const c of codes) { await dialog(page).getByLabel("Find a course").fill(c); await dialog(page).getByRole("checkbox").first().click(); }
    await dialog(page).getByRole("button", { name: `Add ${codes.length}` }).click(); await expect(dialog(page)).toBeHidden();
  };
  await pick("Summer 2027", ["791", "deep neural", "CSE 731"]);
  await pick("Summer 2027", ["thesis"]);
  const rule = (name: string) => page.locator(".row", { hasText: name });
  await expect(rule("CSE791 before the thesis")).toContainText("Finish CSE791 in a semester before CSE700");
  // Half of the thesis, one semester later.
  await page.getByRole("heading", { name: "CSE700" }).click();
  await dialog(page).getByLabel("Credits").fill("6"); await dialog(page).getByLabel("Semester").selectOption("Fall 2027"); await save(page);
  await expect(rule("CSE791 before the thesis")).toContainText("Summer 2027, then Fall 2027");
  // The other half can still be added, with the credits that are left.
  await pick("Spring 2028", ["CSE700"]);
  await expect(page.locator(".keys")).toContainText("21 planned");
  await pick("Fall 2027", ["721", "BUS528"]);
  await expect(rule("At most 2 electives")).toContainText("You have 3, so 1 will not count");
  await page.getByRole("button", { name: "Start this semester" }).click();
  await expect(page.locator(".keys")).toContainText("9 now");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".keys")).toContainText("0 now");
  // A finished course moves out of the plan.
  await page.getByRole("button", { name: "Add a course you have finished" }).click();
  await dialog(page).getByLabel("Code").fill("cse791"); await dialog(page).getByLabel("Grade").selectOption("B"); await save(page);
  await expect(page.locator("main")).toContainText("3 of 36 credits");
  await expect(page.locator("main")).toContainText("4.00 is out of reach now");
  await expect(rule("CSE791 before the thesis")).toContainText("CSE791 is finished");
  await page.reload(); await expect(page.locator("main")).toContainText("3 of 36 credits");
  await show(page, "grades"); await expect(page.getByRole("button", { name: /Degree plan/ })).toContainText("3 of 36 credits finished");
  await show(page, "degree"); await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog(page).getByRole("combobox", { name: /^Degree/ }).selectOption("other"); await dialog(page).getByLabel("What is it called?").fill("B.Sc. in CSE"); await dialog(page).getByLabel("Credits to finish it").fill("136"); await save(page);
  await expect(page.locator("main")).toContainText("3 of 136 credits"); await expect(page.getByRole("heading", { name: "Rules" })).toHaveCount(0);
});
test("search finds things, opens them and comes back", async ({ page }) => {
  await demo(page);
  await show(page, "week");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.type("label");
  await expect(page.locator(".found h2")).toHaveText(["Reading list", "Research groups", "Meeting notes"]);
  await expect(page.locator(".found mark").first()).toHaveText("label");
  await page.locator(".found .row", { hasText: "Fix the image labels" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Group 2");
  await page.goBack();
  await expect(page.getByRole("searchbox")).toHaveValue("label");
  await page.locator(".found .row", { hasText: "Baseline training" }).click();
  await expect(dialog(page).locator("textarea")).toHaveValue(/Reviewed the labels/);
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("searchbox").fill("cse 711"); await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("CSE711");
  await show(page, "today"); await page.keyboard.press("/");
  await page.getByRole("searchbox").fill("zzzz"); await expect(page.locator("main")).toContainText("Nothing found");
  await page.getByRole("button", { name: "Clear" }).click(); await expect(page.getByRole("searchbox")).toHaveValue("");
  await page.getByRole("button", { name: "Back" }).click(); await expect(page.getByRole("heading", { name: "Monday, 8 February" })).toBeVisible();
  // Hidden sections stay out of the results.
  await show(page, "sections"); await page.getByRole("switch", { name: "Reading list" }).click();
  await show(page, "search"); await page.getByRole("searchbox").fill("label");
  await expect(page.locator(".found h2")).toHaveText(["Research groups", "Meeting notes"]);
});
test("reading list: add, paste BibTeX, mark as read, make a table", async ({ page }) => {
  await demo(page);
  await show(page, "paper-p1");
  await page.locator(".row", { hasText: "2 papers to read" }).click();
  await expect(page.getByLabel("Show papers for")).toHaveValue("p1");
  await page.getByRole("button", { name: "Add paper to read" }).click();
  await dialog(page).getByLabel("Title").fill("A new idea"); await dialog(page).getByLabel("Web address").fill("ftp://x"); await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("https://");
  await dialog(page).getByLabel("Web address").fill("https://example.org/idea"); await save(page);
  await expect(page.getByRole("link", { name: "Open A new idea" })).toHaveAttribute("href", "https://example.org/idea");
  await page.getByRole("button", { name: "Add from BibTeX" }).click();
  await dialog(page).getByLabel("Paste it here").fill("nothing here"); await dialog(page).getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("No paper found");
  await dialog(page).getByLabel("Paste it here").fill("@article{a, title={A New Idea}, year=2020}\n@article{b, title={Night {D}riving}, author={Example, Ada and Sample, Ben}, year={2021}}");
  await expect(dialog(page)).toContainText("1 already in your list"); await dialog(page).getByRole("button", { name: "Add 1" }).click();
  await expect(page.locator(".row", { hasText: "Night Driving" })).toContainText("Example and Sample, 2021");
  await page.getByRole("checkbox", { name: "Night Driving" }).click();
  await page.locator(".row", { hasText: "Night Driving" }).getByText("Write what it found").click();
  await dialog(page).getByLabel("What did it find?").fill("Lamps help"); await save(page);
  await page.getByRole("button", { name: "Make a table" }).click();
  await expect(page.locator("#tex")).toContainText("Example and Sample, 2021 & Night Driving & Lamps help");
  await expect(page.locator("#tex")).not.toContainText("few labels");
  await dialog(page).getByRole("button", { name: "Close" }).click();
  // Deleting the project keeps what was read for it.
  await show(page, "paper-p1"); await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog(page).getByRole("button", { name: /Delete/ }).click(); await expect(dialog(page)).toBeHidden();
  await show(page, "reading"); await expect(page.locator(".row", { hasText: "Night Driving" })).toContainText("Lamps help");
});
