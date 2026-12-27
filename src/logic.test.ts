import { cite, readBib, readingTable } from "./cite";
import { catalogue, goalNeeds, kindOf, plain, rank, rules, semestersFrom, tally } from "./credits";
import { around, fold, grouped, marked, search } from "./find";
import { ACCENTS, COLOURS, logoFile, mix, shades } from "./theme";
import "fake-indexeddb/auto";
import { describe, expect, test } from "vitest";
import { calendarFile, classesEnd } from "./calendar";
import { combos, forecast, freeTimes, studyDays } from "./plan";
import { findClasses, readTime } from "./routine";
import { compareRuns, docPage, docText, groupReport, guessMeasure, latexTable, semesterReview, wordTable } from "./tables";
import { addDays, clock, countdown, dayLabel, daysBetween, parse, relative } from "./dates";
import { backupDue, bill, cgpa, idleDays, marks, nextMeeting, reminders, summary, weeksAhead } from "./logic";
import Dexie from "dexie";
import { TABLES, SINCE, emptyData, newSettings, type Row } from "./model";
import { sample } from "./sample";
import { Store, readBackup, type Copies } from "./store";

const T = "2027-02-08";
const course = (items: [number, number | null][], grade = "A", credits = 3): Row<"courses"> =>
  ({ id: "c", code: "CSE711", name: "", credits, grade, finished: false, semester: "", items: items.map(([outOf, got]) => ({ name: "x", outOf, got })) });

describe("dates", () => {
  test("cross months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2027-02-08", "2027-04-12")).toBe(63);
  });
  test("read naturally", () => {
    expect([clock("00:05"), clock("12:00"), clock("18:30")]).toEqual(["12:05 AM", "12:00 PM", "6:30 PM"]);
    expect([relative(T, T), relative("2027-02-09", T), relative("2027-02-05", T)]).toEqual(["Today", "Tomorrow", "3 days ago"]);
    expect([dayLabel("2027-03-01", T), dayLabel("2026-12-26", T)]).toEqual(["Mon 1 Mar", "Sat 26 Dec 2026"]);
    expect([countdown(80), countdown(60), countdown(5), countdown(0)]).toEqual(["in 1 h 20 min", "in 1 h", "in 5 min", "now"]);
  });
});
describe("grades", () => {
  test("what is needed for an A, never rounded down", () => {
    const m = marks(course([[5, 4.5], [10, 9.5], [30, null], [55, null]]));
    expect([m.message, m.lost, m.canLose]).toEqual(["Need 89.5% on the rest for an A", 1, 9]);
    expect(14 + 0.895 * 85).toBeGreaterThanOrEqual(90);
  });
  test("edges", () => {
    expect(marks(course([[100, null]])).message).toBe("No marks yet. Aim for 90%");
    expect(marks(course([[100, 90]])).message).toBe("You reached an A");
    expect(marks(course([[100, 89.9]])).message).toBe("You finished on 89.9");
    expect(marks(course([[50, 30], [50, null]])).message).toBe("An A is out of reach now");
    expect(marks(course([[50, 40], [50, null]])).message).toBe("Need 100% on the rest for an A");
    expect(marks(course([[95, 92], [5, null]])).message).toBe("An A is already safe");
    expect(marks(course([[50, 0], [50, null]])).message).toBe("An A is out of reach now");
  });
  test("CGPA is weighted by credits", () => {
    expect(cgpa([])).toBeNull();
    expect(cgpa([course([], "A"), course([], "A"), course([], "A-")])).toBeCloseTo(3.9);
    expect(cgpa([course([], "A", 12), course([], "B", 3)])).toBeCloseTo(3.8);
  });
});
test("tuition: waiver covers tuition only", () => {
  const b = { id: "b", name: "", credits: 9, perCredit: 6600, waiver: 50, semesterFee: 4500, other: 0, order: 1 };
  const pay = (amount: number, billId = "b") => ({ id: String(amount), billId, amount, date: T, note: "" });
  expect(bill(b, [pay(30000), pay(999, "other")])).toMatchObject({ total: 34200, paid: 30000, left: 4200, extra: 0 });
  expect(bill({ ...b, waiver: 0 }, [])).toMatchObject({ total: 63900 });
  expect(bill(b, [pay(40000)])).toMatchObject({ left: 0, extra: 5800 });
});
describe("reminders", () => {
  const at = (h: number, m = 0) => new Date(2027, 1, 8, h, m);
  const data = () => ({ ...emptyData(), settings: [newSettings(T)] });
  const ev = (kind: "exam" | "meeting" | "duty" | "assignment", date: string, time: string, owner = "") => ({ id: kind, kind, title: kind, date, time, place: "", owner, done: false });
  test("exams and assignments a day before, meetings and duties twice", () => {
    const d = data();
    d.events = [ev("exam", "2027-02-10", "18:30"), ev("assignment", "2027-02-11", "23:59"), ev("meeting", "2027-02-12", "15:00"), ev("duty", "2027-02-13", "09:00")];
    expect(reminders(d, at(8)).map((r) => r.at)).toEqual([parse("2027-02-09", "09:00"), parse("2027-02-10", "09:00"), parse("2027-02-11", "09:00"), parse("2027-02-12", "09:00"), parse("2027-02-12", "14:00"), parse("2027-02-13", "08:00")]);
  });
  test("classes an hour before, every week, also just after midnight", () => {
    const d = data();
    d.slots = [{ id: "a", title: "A", day: 1, start: "18:30", end: "21:30", place: "", kind: "class" }, { id: "b", title: "B", day: 0, start: "00:30", end: "01:30", place: "", kind: "class" }];
    expect(reminders(d, at(8)).map((r) => r.weekly)).toEqual([{ weekday: 2, hour: 17, minute: 30 }, { weekday: 7, hour: 23, minute: 30 }]);
  });
  test("nothing for the past, finished, hidden or switched off", () => {
    const d = data();
    d.events = [ev("exam", "2027-02-07", "10:00"), { ...ev("assignment", "2027-02-20", "10:00"), done: true }, ev("duty", "2027-02-20", "10:00")];
    d.settings[0].hidden = ["duties"];
    expect(reminders(d, at(8))).toEqual([]);
    d.settings[0] = { ...d.settings[0], hidden: [], reminders: false };
    expect(reminders(d, at(8))).toEqual([]);
  });
});
test("an unfinished past meeting is still the next one to finish", () => {
  const e = (id: string, date: string, done = false) => ({ id, kind: "meeting" as const, title: "", date, time: "10:00", place: "", owner: "g", done });
  expect(nextMeeting([e("later", "2027-02-20"), e("missed", "2027-02-06"), e("old", "2027-01-01", true)], "g")?.id).toBe("missed");
});
test("nudges and backup timing", () => {
  expect([idleDays("2027-01-05", T), idleDays("2027-03-01", T)]).toEqual([34, 0]);
  expect([backupDue("", "2027-01-25", T), backupDue("2027-01-26", "2026-01-01", T)]).toEqual([true, false]);
});
describe("storage", () => {
  test("demo, undo, backup and restore", async () => {
    const s = new Store("demo");
    await s.start();
    const first = await s.read();
    expect(summary(first, first.groups[1], first.tasks[0].date)).toContain("- Train the baseline model (Student D)");
    const undo = await s.change(async (w) => { await w.del("groups", "g1"); await w.patch("papers", "p1", { stage: 5 }); await w.put("papers", { ...first.papers[0], id: "new" }); });
    expect((await s.read()).groups).toHaveLength(1);
    await undo();
    expect(await s.read()).toEqual(first);
    const file = await s.backup();
    await s.change((w) => w.del("papers", "p1"));
    await s.restore(readBackup(file).data);
    expect(await s.read()).toEqual(first);
    expect(readBackup((await s.recovery())!).data.papers.map((p) => p.id)).not.toContain("p1");
  });
  test("a failed change leaves nothing behind", async () => {
    const s = new Store("personal");
    await s.start(["groups"]);
    const before = await s.read();
    await expect(s.change(async (w) => { await w.put("dates", { id: "x", title: "ok", date: T }); await w.put("dates", { id: "y", title: "bad", date: "soon" }); })).rejects.toThrow();
    expect(await s.read()).toEqual(before);
  });
  test("bad backups are refused", () => {
    const good = { app: "UpGrade", version: 1, savedAt: "", data: sample(T) };
    expect(readBackup(JSON.stringify(good)).data.papers).toHaveLength(3);
    const bad = (f: (g: typeof good) => void) => { const g = structuredClone(good); f(g); return () => readBackup(JSON.stringify(g)); };
    expect(() => readBackup("hello")).toThrow("isn’t a backup");
    expect(bad((g) => { g.app = "Other"; })).toThrow("isn’t an UpGrade");
    expect(bad((g) => { g.version = 2; })).toThrow("newer");
    expect(bad((g) => { g.data.papers[0].code = 500; })).toThrow("damaged");
    expect(bad((g) => { g.data.papers.push(g.data.papers[0]); })).toThrow("repeated");
    expect(bad((g) => { g.data.groups = []; })).toThrow("missing");
  });
});
describe("calendar file", () => {
  const d = sample(T), file = (hidden: string[] = [], alarms = true) => calendarFile({ ...d, settings: [{ ...d.settings[0], hidden }] }, T, "2027-05-20", alarms, new Date(Date.UTC(2027, 1, 8, 8)));
  const lines = (t: string) => t.replace(/\r\n /g, "").split("\r\n");
  test("holds classes, meetings, exams and deadlines", () => {
    const { text, count } = file(), l = lines(text);
    expect(count).toBe(d.slots.length + d.events.length);
    expect(l.filter((x) => x === "BEGIN:VEVENT")).toHaveLength(count);
    expect(l).toContain("RRULE:FREQ=WEEKLY;UNTIL=20270520T235900");
    expect(l).toContain("SUMMARY:Exam: CSE711 Quiz 2");
    expect(l).toContain("SUMMARY:Group 2 meeting");
    expect(l).toContain("LOCATION:Library\\, level 5");
    expect(text.split("\r\n").every((x) => new TextEncoder().encode(x).length <= 75)).toBe(true);
    expect(new Set(l.filter((x) => x.startsWith("UID:"))).size).toBe(count);
  });
  test("alerts match the reminders: 9 AM the day before an 11:59 PM deadline", () => {
    const l = lines(file().text), at = l.indexOf("SUMMARY:Due: CSE754 Assignment 1");
    expect(l.slice(at, at + 7)).toContain("TRIGGER:-PT2339M");
    expect(file([], false).text).not.toContain("VALARM");
  });
  test("leaves out hidden sections and finished work", () => {
    expect(file(["week", "groups", "exams", "duties"]).count).toBe(2);
    expect(calendarFile({ ...d, slots: [], events: d.events.map((e) => ({ ...e, done: true })) }, T, "2027-05-20", true).count).toBe(0);
  });
  test("classes stop at the first final exam date", () => expect([classesEnd(d, T), classesEnd({ ...d, dates: [] }, T)]).toEqual([addDays(T, 90), addDays(T, 112)]));
});
test("weeks ahead", () => {
  const w = weeksAhead(sample("2027-02-08"), "2027-02-08", []);
  expect(w.map((x) => x.name)).toEqual(["This week", "Next week", "21 to 27 Feb", "28 Feb to 6 Mar", "7 to 13 Mar", "14 to 20 Mar"]);
  expect(w[0]).toMatchObject({ total: 4, text: "1 deadline, 2 meetings, 1 exam duty" });
  expect(w[4]).toMatchObject({ total: 1, text: "1 exam" });
  expect(w[2].text).toBe("Nothing planned");
  expect(weeksAhead(sample("2027-02-08"), "2027-02-08", ["groups", "duties"])[0].total).toBe(1);
});
describe("routine PDF", () => {
  const row = (y: number, ...cells: [number, string][]) => cells.map(([x, text]) => ({ x, y, text, page: 1 }));
  test("reads times, and never guesses morning or evening", () => {
    expect(["6:30pm", "12:00 PM", "12:15am", "8.00 AM", "18:30", "6:30", "25:00", "13:00pm"].map(readTime)).toEqual(["18:30", "12:00", "00:15", "08:00", "18:30", "", "", ""]);
  });
  test("joins names from the course list with rows of the routine", () => {
    const l = findClasses([
      ...row(700, [84, "ABC711"], [313, "Prof. One (ONE)"], [136, "GeneraYve Learning"]),
      ...row(655, [136, "InformaYon and"]), ...row(648, [84, "ABC726"], [313, "Dr. Two (TWO)"]), ...row(641, [136, "Human Factors"]),
      ...row(300, [127, "1"], [169, "ABC700"], [246, "TWO"], [312, "N/A"], [376, "N/A"]),
      ...row(286, [127, "2"], [169, "ABC711"], [246, "ONE"], [303, "Monday"], [368, "6:30pm"]),
      ...row(272, [127, "3"], [169, "ABC726"], [246, "TWO"], [303, "Saturday"], [368, "2:00pm"]),
      ...row(258, [127, "4"], [169, "ABC726"], [246, "TWO"], [303, "Saturday"], [368, "2:00pm"]),
    ]);
    expect(l).toEqual([
      { code: "ABC711", name: "Generative Learning", teacher: "ONE", meets: [{ day: 1, start: "18:30", end: "", room: "" }] },
      { code: "ABC726", name: "Information and Human Factors", teacher: "TWO", meets: [{ day: 6, start: "14:00", end: "", room: "" }] },
    ]);
  });
  test("reads two days, end times and rooms on one row", () => {
    const l = findClasses(row(500, [10, "ABC110-02"], [80, "XYZ"], [120, "Sunday, Tuesday 08:00 AM - 09:20 AM 09B-12C"], [300, "Thu 11:00 AM-1:50 PM 10A-04L"]));
    expect(l.flatMap((c) => c.meets).map((c) => [c.day, c.start, c.end, c.room])).toEqual([[0, "08:00", "09:20", "09B-12C"], [2, "08:00", "09:20", "09B-12C"], [4, "11:00", "13:50", "10A-04L"]]);
  });
  test("finds nothing in other text", () => expect(findClasses(row(1, [1, "Meet on Monday 6:30pm in room 204"]))).toEqual([]));
});

describe("semester planner", () => {
  const o = (code: string, day: number, start = "18:30", must = false, id = code + day + start) => ({ id, code, name: "", teacher: "", credits: 3, must, meets: [{ day, start, end: start === "18:30" ? "21:30" : "17:00", room: "" }] });
  const codes = (l: ReturnType<typeof combos>) => l.map((c) => c.picks.map((p) => p.code + p.meets[0].day).join(" "));
  test("only plans without clashes, fewest days first", () => {
    expect(codes(combos([o("A", 1), o("B", 1), o("C", 2), o("D", 1, "14:00")], 2))).toEqual(["A1 D1", "B1 D1", "A1 C2", "B1 C2", "C2 D1"]);
  });
  test("the order of the courses in storage does not matter", () => {
    const l = [o("A", 1), o("B", 1), o("C", 2), o("A", 3), o("D", 4)];
    expect(codes(combos(l.slice().reverse(), 2))).toEqual(codes(combos(l, 2)));
  });
  test("two sections of one course are never taken together", () => expect(codes(combos([o("A", 1), o("A", 2), o("B", 3)], 2))).toEqual(["A1 B3", "A2 B3"]));
  test("must-take courses are in every plan", () => {
    expect(codes(combos([o("A", 1), o("B", 2), o("C", 3, "18:30", true)], 2))).toEqual(["A1 C3", "B2 C3"]);
    expect(combos([o("A", 1, "18:30", true), o("B", 1, "18:30", true)], 2)).toEqual([]);
    expect(combos([o("A", 1, "18:30", true), o("B", 2, "18:30", true)], 1)).toEqual([]);
  });
  test("back-to-back classes are fine, and big lists stop in time", () => {
    const a = o("A", 1), b = o("B", 1, "14:00"); b.meets[0].end = "18:30";
    expect(combos([a, b], 2)).toHaveLength(1);
    const t = performance.now(), many = Array.from({ length: 40 }, (_, i) => o(`X${i}`, i % 7, i % 2 ? "14:00" : "18:30"));
    expect(combos(many, 5).length).toBe(3000);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});
describe("free times and study days", () => {
  const d = sample(T);
  test("never on top of a class or meeting, or on a Friday", () => {
    const l = freeTimes(d, addDays(T, 1));
    expect(l).toHaveLength(6);
    for (const x of l) {
      expect(parse(x.date).getDay()).not.toBe(5);
      const at = Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3));
      for (const s of d.slots.filter((s) => s.day === parse(x.date).getDay())) expect(at + 60 <= Number(s.start.slice(0, 2)) * 60 + Number(s.start.slice(3)) || at >= Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3))).toBe(true);
      for (const e of d.events.filter((e) => e.date === x.date && e.kind !== "assignment")) expect(Math.abs(at - (Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3))))).toBeGreaterThanOrEqual(60);
    }
  });
  test("a full day offers nothing", () => expect(freeTimes({ ...emptyData(), slots: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ id: String(day), title: "", day, start: "08:00", end: "22:00", place: "", kind: "class" })) }, T)).toEqual([]));
  test("study days avoid busy days and stay before the exam", () => {
    const busy = { ...emptyData(), tasks: [0, 1, 3, 4].map((n) => ({ id: String(n), title: "", date: addDays(T, n), done: false, paperId: "" })) };
    expect(studyDays(busy, T, addDays(T, 6), 2)).toEqual([addDays(T, 2), addDays(T, 5)]);
    expect(studyDays(busy, T, addDays(T, 1), 3)).toEqual([T, T, T]);
  });
});
describe("forecast", () => {
  test("waits for three marks", () => expect([forecast(course([[10, 9], [90, null]])), forecast(course([[50, 40], [50, 45]]))]).toEqual([{ ready: false, more: 2 }, { ready: false, more: 0 }]));
  test("equal marks still leave some doubt", () => {
    const f = forecast(course([[10, 8], [10, 8], [10, 8], [70, null]]));
    if (!f.ready) throw new Error();
    expect(f.low).toBeLessThan(80); expect(f.high).toBeGreaterThan(80); expect(f.high - f.low).toBeLessThan(20);
  });
  test("uneven marks give a wider range, never outside what is possible", () => {
    const a = forecast(course([[10, 8], [10, 8], [10, 8], [70, null]])), b = forecast(course([[10, 2], [10, 10], [10, 6], [70, null]]));
    if (!a.ready || !b.ready) throw new Error();
    expect(b.high - b.low).toBeGreaterThan(a.high - a.low); expect(b.low).toBeGreaterThanOrEqual(18); expect(b.high).toBeLessThanOrEqual(88);
  });
  test("is right about 8 times out of 10 in made-up semesters", () => {
    let seed = 7, hit = 0;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
    for (let k = 0; k < 4000; k++) {
      const p = [10, 10, 10, 30, 40].map((w) => [w, (w * Math.min(100, Math.max(0, 75 + 9 * normal()))) / 100]), end = p.reduce((a, x) => a + x[1], 0);
      const f = forecast(course(p.map(([w, g], i) => [w, i < 3 ? g : null])));
      if (f.ready && end >= f.low - 0.5 && end <= f.high + 0.5) hit++;
    }
    expect(hit / 4000).toBeGreaterThan(0.77); expect(hit / 4000).toBeLessThan(0.88);
  });
});
describe("reports", () => {
  const d = sample(T);
  test("group report counts each person's work and leaves out emails", () => {
    const r = groupReport(d, d.groups[1], addDays(T, -30), T), t = docText(r);
    expect(r.parts[0].rows).toEqual([["Student D", "1 finished, 1 open, 1 carried over"], ["Student E", "1 finished, 1 open"], ["Whole group", "1 finished"]]);
    expect(t).toContain("- Collect the sign images: Student D, 1 Feb 2027");
    expect(t + docPage(r)).not.toMatch(/example\.com|Today/);
    expect(groupReport(d, d.groups[1], T, T).parts[1].rows).toHaveLength(1);
  });
  test("a saved page cannot run code hidden in a name", () => expect(docPage({ title: "<script>x</script>", sub: "", parts: [{ title: "a", rows: [["<img src=x onerror=y>"]] }] })).not.toMatch(/<script|<img/));
  test("semester review", () => {
    const t = docText(semesterReview(d, "This semester", addDays(T, -13), T, T, () => true));
    expect(t).toContain("Courses, GPA 4.00 if grades go as expected");
    expect(t).toContain("- Low-light object detection: Reading to experiments");
    expect(t).toContain("- Group tasks finished: 4");
    expect(docText(semesterReview(d, "This semester", T, T, T, (s) => s !== "tuition"))).not.toContain("Tuition");
  });
  test("thesis tables mark the best run and stay valid LaTeX", () => {
    const runs = [{ id: "a", title: "Base_1", settings: "batch 32\nlr 1e-3", result: "Accuracy 71.2%", date: T, score: 71.2 }, { id: "b", title: "50% data & more", settings: "", result: "", date: T, score: 80 }, { id: "c", title: "Failed", settings: "", result: "", date: T }];
    const x = latexTable(runs, "Accuracy (%)", false);
    expect(x).toContain("Run & Settings & Accuracy (\\%) \\\\");
    expect(x).toContain("Base\\_1 & batch 32, lr 1e-3 & 71.2 \\\\");
    expect(x).toContain("\\textbf{50\\% data \\& more} &  & \\textbf{80} \\\\");
    expect(latexTable(runs, "Loss", true)).toContain("\\textbf{71.2}");
    expect(wordTable(runs, "Accuracy", false).html).toContain("<b>80</b>");
    expect(guessMeasure(runs)).toBe("Accuracy (%)");
  });
  test("comparing runs finds what changed", () => {
    const run = (settings: string) => ({ id: settings, title: "", settings, result: "", date: T });
    expect(compareRuns(run("10 epochs, batch 32, Adam"), run("10 epochs, batch 16\nSGD"))).toEqual({ changed: [["batch 32", "batch 16"]], onlyA: ["Adam"], onlyB: ["SGD"], same: ["10 epochs"] });
    expect(compareRuns(run("learning rate 1e-3"), run("learning rate 3e-4")).changed).toHaveLength(1);
  });
});
test("data from version 1.2 opens, and its backups still restore", async () => {
  const old = new Dexie("upgrade-personal"), full = sample(T);
  await Dexie.delete("upgrade-personal");
  old.version(1).stores({ ...Object.fromEntries(TABLES.filter((t) => !SINCE[t]).map((t) => [t, "id"])), recovery: "id" });
  await old.table("tasks").bulkPut(full.tasks); await old.table("settings").bulkPut(full.settings); old.close();
  const s = new Store("personal");
  await s.start();
  expect((await s.read()).tasks).toHaveLength(full.tasks.length);
  const { options: _o, history: _h, ...before } = full;
  const back = readBackup(JSON.stringify({ app: "UpGrade", version: 1, savedAt: "", data: before })).data;
  expect([back.options, back.history, back.papers.length]).toEqual([[], [], 3]);
  await s.restore(back);
  expect((await s.read()).papers).toHaveLength(3);
});

describe("theme colours", () => {
  const light = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  test.each(ACCENTS)("%s is easy to read in light and dark", (k) => {
    const { acc, ink } = COLOURS[k];
    for (const back of ["#ffffff", "#f6f6f4", mix("#ffffff", acc, 0.12)]) expect(contrast(acc, back)).toBeGreaterThanOrEqual(4.5);
    for (const back of ["#121314", "#1c1e20", mix("#1c1e20", ink, 0.12)]) expect(contrast(ink, back)).toBeGreaterThanOrEqual(4.5);
  });
  test("each colour gives its own logo, with nothing left unfilled", () => {
    const all = ACCENTS.map((k) => logoFile(COLOURS[k].acc));
    expect(new Set(all).size).toBe(ACCENTS.length);
    for (const s of all) expect(s).not.toMatch(/var\(|undefined|NaN/);
    expect(shades("#2457c5")["--lg-mid"]).toBe("#2457c5");
  });
});

describe("degree plan", () => {
  const deg = (program: Row<"degree">["program"] = "ds", goal = 4, total = 36): Row<"degree"> => ({ id: "main", program, name: "", total, goal });
  let n = 0;
  const c = (code: string, grade = "", x: Partial<Row<"courses">> = {}): Row<"courses"> => ({ id: `c${n++}`, code, name: "", credits: 3, grade: grade || "A", finished: !!grade, semester: "Spring 2027", items: [], ...x });
  const p = (code: string, semester: string, credits = 3): Row<"plans"> => ({ id: `p${n++}`, code, name: "", credits, semester });
  const data = (courses: Row<"courses">[], plans: Row<"plans">[] = []) => ({ ...emptyData(), courses, plans });
  test("knows what each BRACU course counts as", () => {
    const k = (code: string, prog: Row<"degree">["program"] = "ds") => kindOf(deg(prog), code);
    expect(["CSE791", "cse 711", "CSE731", "BUS528", "CSE721", "CSE700B", "CSE111", "CSE798"].map((x) => k(x))).toEqual(["core", "elective", "outside", "outside", "outside", "thesis", "none", "none"]);
    expect([k("CSE721", "cyber"), k("CSE711", "cyber"), k("CSE711", "cse"), k("BUS528", "cse")]).toEqual(["elective", "outside", "elective", "outside"]);
    expect([k("CSE798", "meng"), k("CSE791", "meng"), k("CSE700", "meng"), k("ABC1", "other")]).toEqual(["thesis", "elective", "none", "elective"]);
    expect(kindOf(deg(), "CSE731", "elective")).toBe("elective");
    for (const prog of ["ds", "cyber", "cse", "meng"] as const) { const l = catalogue(deg(prog)); expect(new Set(l.map((x) => x.code)).size).toBe(l.length); expect(tally(emptyData(), deg(prog)).total).toBe(36); }
  });
  test("counts credits, and leaves out failed, repeated and extra courses", () => {
    const t = tally(data([c("CSE791", "A"), c("CSE711", "F"), c("CSE711"), c("CSE731", "A"), c("CSE708", "A")], [p("CSE721", "Fall 2027"), p("CSE711", "Fall 2027"), p("CSE700A", "Fall 2027", 6), p("CSE700B", "Spring 2028", 6)]), deg());
    expect([t.done, t.now, t.plan, t.left, t.outside]).toEqual([9, 3, 12, 12, 3]);
    expect(t.items.filter((i) => !i.counted).map((i) => [i.code, i.state])).toEqual([["CSE711", "done"], ["CSE711", "plan"], ["CSE721", "plan"]]);
    const many = tally(data(["710", "711", "713", "716", "717", "741", "751", "752"].map((x) => c(`CSE${x}`, "A"))), deg());
    expect([many.done, many.left]).toEqual([21, 15]);
    expect([tally(data([c("X1", "A"), c("X2", "", { credits: 4 })]), deg("other", 3, 120)).left, tally(emptyData(), deg("other", 3, 0)).total]).toEqual([113, 0]);
  });
  test("says what a goal needs", () => {
    const need = (courses: Row<"courses">[], goal: number) => goalNeeds(data(courses), deg("ds", goal)).head;
    expect(need([], 4)).toBe("You need an A in everything");
    expect(need([c("CSE791", "A")], 4)).toBe("You need an A in everything");
    const b = goalNeeds(data([c("CSE791", "B")]), deg());
    expect([b.head, b.text]).toEqual(["4.00 is out of reach now", "With an A in everything left, you finish on 3.91."]);
    const x = goalNeeds(data([c("CSE791", "B")]), deg("ds", 3.7)); // (3.7 * 36 - 9) / 33 = 3.7636, and the first grade at or above it is A
    expect([x.head, x.text]).toEqual(["A in everything left is enough", "You need 3.77 on average over the 33 credits still to finish."]);
    expect(need([], 3.3)).toBe("B+ in everything left is enough");
    const all = ["710", "711", "713", "716", "717", "741", "751"].map((k) => c(`CSE${k}`, "A"));
    expect(need([c("CSE791", "A"), ...all, c("CSE700", "A", { credits: 12 })], 4)).toBe("You reached your goal");
    expect(need([c("CSE791", "B"), ...all, c("CSE700", "A", { credits: 12 })], 4)).toBe("You finished on 3.91");
    expect(goalNeeds(emptyData(), deg("other", 4, 0)).head).toBe("Add the credits of your degree first");
  });
  test("checks BRACU's rules", () => {
    const of = (courses: Row<"courses">[], plans: Row<"plans">[] = []) => rules(data(courses, plans), deg()).map((r) => r.state).join(" ");
    expect(of([])).toBe("ok todo todo");
    expect(of([c("CSE791")], [p("CSE700", "Fall 2027", 12)])).toBe("ok ok todo");
    expect(of([], [p("CSE791", "Fall 2027"), p("CSE700B", "Fall 2027", 6)])).toBe("ok warn todo");
    expect(of([], [p("CSE791", "Fall 2027"), p("CSE700A", "Fall 2027", 6), p("CSE700B", "Spring 2028", 6)])).toBe("ok ok todo");
    expect(of([], [p("CSE700", "Fall 2027", 12)])).toBe("ok warn todo");
    expect(of([c("CSE791", "F"), c("CSE731", "C"), c("CSE708"), c("CSE721")])).toBe("warn todo warn warn");
    expect(of([c("CSE791", "A"), c("CSE711", "B")], [p("CSE700", "Summer 2027", 12)])).toBe("ok ok ok");
    expect(rules(emptyData(), deg("other"))).toEqual([]);
  });
  test("puts semesters in order", () => {
    expect([semestersFrom("2026-12-27", 3), semestersFrom("2027-05-01", 2), semestersFrom("2027-04-30", 1)]).toEqual([["Fall 2026", "Spring 2027", "Summer 2027"], ["Summer 2027", "Fall 2027"], ["Spring 2027"]]);
    expect(rank("Fall 2026")! < rank("spring, 2027")! && rank("Spring 2027")! < rank("Summer 2027")!).toBe(true);
    expect([rank("This semester"), plain("cse-711 ")]).toEqual([null, "CSE711"]);
  });
});

describe("reading list", () => {
  test("shortens authors", () => {
    expect([["Kaiming He, Xiangyu Zhang, Shaoqing Ren", "2016"], ["Ada Example, Ben Sample", "2024"], ["Ada Example", ""], ["", "2020"], ["Vaswani et al.", "2017"], ["Ada Example and Ben Sample", "2024"]].map(([authors, year]) => cite({ authors, year }))).toEqual(["He et al., 2016", "Example and Sample, 2024", "Example", "2020", "Vaswani et al., 2017", "Example and Sample, 2024"]);
  });
  test("reads BibTeX the way Google Scholar and Zotero write it", () => {
    const l = readBib(`@inproceedings{he2016deep,\n  title={Deep {R}esidual learning \\& more},\n  author={He, Kaiming and Zhang, Xiangyu and others},\n  year={2016}\n}\n\n@comment{x, title={No}}\n@article{a,title = "Quoted {\\"o}ne, two", author="M{\\"u}ller, J{\\'e}r\\^{o}me and Erd\\H{o}s, Paul", date = {2021-05-02}, doi = {https://doi.org/10.1/ab_c}, month=jan,}\n@misc{b, title={With a link}, year=2020, url={https://example.org/a\\_b}}\n@misc{c, title={Bad link}, url={javascript:alert(1)}}\n@misc{d, author={Nobody}}`);
    expect(l).toEqual([
      { title: "Deep Residual learning & more", authors: "Kaiming He et al.", year: "2016", url: "" }, { title: "Quoted öne, two", authors: "Jérôme Müller, Paul Erdős", year: "2021", url: "https://doi.org/10.1/ab_c" },
      { title: "With a link", authors: "", year: "2020", url: "https://example.org/a_b" }, { title: "Bad link", authors: "", year: "", url: "" },
    ]);
    expect([readBib("hello"), readBib("@article{x, title={never closed"), readBib("@")].map((x) => x.length)).toEqual([0, 1, 0]);
    const t = Date.now(); readBib("@a{b,".repeat(20000)); readBib(`@a{b,title=${"{".repeat(200000)}`); expect(Date.now() - t).toBeLessThan(2000);
  });
  test("makes a table that LaTeX and Word accept", () => {
    const t = readingTable([{ id: "1", title: "50% <b>", authors: "Ada Example", year: "2024", url: "", paperId: "", read: true, readOn: T, note: "Up\nand_down", added: T }]);
    expect(t.latex).toContain("Example, 2024 & 50\\% <b> & Up, and\\_down \\\\");
    expect(t.word.html).toContain("50% &lt;b&gt;"); expect(t.word.text.split("\n")).toHaveLength(2);
  });
});

describe("search", () => {
  const d = sample(T), titles = (q: string, hidden: string[] = []) => search(d, q, T, hidden).map((h) => h.title);
  test("finds every kind of entry by any word", () => {
    expect(titles("LABEL")).toContain("Fix the image labels");
    expect(titles("image fix")).toContain("Fix the image labels");
    expect([titles("cse 711")[0], titles("cse711")[0]]).toEqual(["CSE711 Advanced Machine Learning", "CSE711 Advanced Machine Learning"]);
    expect([titles(""), titles("   "), titles("zzzz")]).toEqual([[], [], []]);
    const seen = new Set(["a", "e", "i", "o", "s", "2"].flatMap((q) => search(d, q, T, []).map((h) => h.table)));
    for (const t of TABLES) if (!["degree", "settings", "payments", "bills", "semesters", "history", "options"].includes(t) && d[t].length) expect(seen).toContain(t);
  });
  test("shows nothing from hidden sections", () => {
    const all = ["papers", "groups", "thesis", "reading", "week", "assignments", "exams", "duties", "grades", "tuition", "calendar", "degree", "planner", "review"];
    expect(new Set(["a", "e", "i", "o", "s"].flatMap((q) => search(d, q, T, all).map((h) => h.table)))).toEqual(new Set(["tasks"]));
    expect(search(d, "label", T, ["groups"]).map((h) => h.group)).toEqual(["Reading list"]);
  });
  test("ignores accents, keeps Bangla, and shows the part that matched", () => {
    expect([fold("Müller"), fold("কাজ")]).toEqual(["muller", "কাজ"]);
    expect(marked("Labels and label", ["label"])).toEqual([["Label", true], ["s and ", false], ["label", true]]);
    const long = `${"word ".repeat(60)}needle ${"tail ".repeat(60)}`, cut = around(long, ["needle"]);
    expect(cut).toMatch(/^….*needle.*…$/); expect(cut.length).toBeLessThan(160);
    expect(grouped(search(d, "label", T, [])).map((g) => g.name)).toHaveLength(3);
  });
});
test("data from version 1.4 opens with the new lists empty", async () => {
  const old = new Dexie("upgrade-personal"), full = sample(T), at = (v: number) => Object.fromEntries(TABLES.filter((t) => (SINCE[t] ?? 1) === v).map((t) => [t, "id"]));
  await Dexie.delete("upgrade-personal");
  old.version(1).stores({ ...at(1), recovery: "id" }); old.version(2).stores(at(2));
  await old.table("courses").bulkPut(full.courses); await old.table("settings").bulkPut(full.settings); old.close();
  const s = new Store("personal"); await s.start();
  const now = await s.read();
  expect([now.courses.length, now.degree, now.plans, now.readings]).toEqual([full.courses.length, [], [], []]);
});

describe("the second copy on Android", () => {
  const disk = () => { const files = ["", ""]; return { files, read: async () => [...files], write: async (i: number, json: string) => { files[i] = json; } }; };
  const open = async (copies: Copies) => { const s = new Store("personal", copies); await s.start(); return s; };
  const add = async (s: Store, title: string) => { const undo = await s.change((w) => w.put("tasks", { id: title, title, date: T, done: false, paperId: "" })); await s.copy(); return undo; };
  const titles = async (s: Store) => (await s.read()).tasks.map((t) => t.title).sort();
  const fresh = async () => { await Dexie.delete("upgrade-personal"); const f = disk(), s = await open(f); return { f, s }; };
  test("brings everything back when Android deleted the database", async () => {
    const { f, s } = await fresh();
    await add(s, "a"); await add(s, "b"); s.db.close(); await Dexie.delete("upgrade-personal");
    const again = await open(f);
    expect(await titles(again)).toEqual(["a", "b"]);
    await add(again, "c"); again.db.close(); await Dexie.delete("upgrade-personal");
    expect(await titles(await open(f))).toEqual(["a", "b", "c"]);
  });
  test("brings back entries the database lost, also undone and restored ones", async () => {
    const { f, s } = await fresh();
    await add(s, "a");
    const lose = async (st: Store, title: string) => { await st.db.table("tasks").delete(title); const r = await st.db.table("recovery").get("rev"); await st.db.table("recovery").put({ id: "rev", json: String(Number(r.json) - 1) }); st.db.close(); };
    await add(s, "b"); await lose(s, "b");
    const x = await open(f); expect(await titles(x)).toEqual(["a", "b"]);
    const undo = await add(x, "c"); await undo(); await x.copy(); x.db.close();
    const y = await open(f); expect(await titles(y)).toEqual(["a", "b"]);
    await y.restore(sample(T)); await y.copy(); y.db.close(); await Dexie.delete("upgrade-personal");
    expect((await (await open(f)).read()).papers).toHaveLength(3);
  });
  test("a half-written copy is ignored, and an older copy never replaces newer data", async () => {
    const { f, s } = await fresh();
    await add(s, "a"); await add(s, "b"); s.db.close();
    const newest = f.files.map((x) => JSON.parse(x).rev), i = newest[0] > newest[1] ? 0 : 1, good = f.files[i];
    f.files[i] = good.slice(0, 200);
    const x = await open(f); expect(await titles(x)).toEqual(["a", "b"]); await x.copy(); x.db.close();
    f.files[i] = "\u0000".repeat(500); await Dexie.delete("upgrade-personal");
    expect(await titles(await open(f))).toEqual(["a"]);
  });
  test("a copy that cannot be read or written never stops the app", async () => {
    await Dexie.delete("upgrade-personal");
    const s = await open({ read: async () => { throw new Error("x"); }, write: async () => { throw new Error("full"); } });
    await add(s, "a"); expect(await titles(s)).toEqual(["a"]);
  });
  test("quick saves share a write and the last one always gets in", async () => {
    const { f, s } = await fresh();
    await Promise.all(Array.from({ length: 20 }, (_, i) => s.change((w) => w.put("tasks", { id: `${i}`, title: `${i}`, date: T, done: false, paperId: "" })))); await s.copy();
    expect(Math.max(...f.files.filter(Boolean).map((x) => JSON.parse(x).data.tasks.length))).toBe(20);
  });
});
