import "fake-indexeddb/auto";
import { describe, expect, test } from "vitest";
import { calendarFile, classesEnd } from "./calendar";
import { findClasses, readTime } from "./routine";
import { addDays, clock, countdown, dayLabel, daysBetween, parse, relative } from "./dates";
import { backupDue, bill, cgpa, idleDays, marks, nextMeeting, reminders, summary, weeksAhead } from "./logic";
import { emptyData, newSettings, type Row } from "./model";
import { sample } from "./sample";
import { Store, readBackup } from "./store";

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
      { code: "ABC711", name: "Generative Learning", teacher: "ONE", day: 1, start: "18:30", end: "", room: "" },
      { code: "ABC726", name: "Information and Human Factors", teacher: "TWO", day: 6, start: "14:00", end: "", room: "" },
    ]);
  });
  test("reads two days, end times and rooms on one row", () => {
    const l = findClasses(row(500, [10, "ABC110-02"], [80, "XYZ"], [120, "Sunday, Tuesday 08:00 AM - 09:20 AM 09B-12C"], [300, "Thu 11:00 AM-1:50 PM 10A-04L"]));
    expect(l.map((c) => [c.day, c.start, c.end, c.room])).toEqual([[0, "08:00", "09:20", "09B-12C"], [2, "08:00", "09:20", "09B-12C"], [4, "11:00", "13:50", "10A-04L"]]);
  });
  test("finds nothing in other text", () => expect(findClasses(row(1, [1, "Meet on Monday 6:30pm in room 204"]))).toEqual([]));
});
