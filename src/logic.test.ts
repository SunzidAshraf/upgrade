import "fake-indexeddb/auto";
import { describe, expect, test } from "vitest";
import { addDays, clock, countdown, dayLabel, daysBetween, parse, relative } from "./dates";
import { backupDue, bill, cgpa, idleDays, marks, nextMeeting, reminders, summary } from "./logic";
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
