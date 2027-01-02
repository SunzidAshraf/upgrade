import { ACCENTS } from "./theme";
import { z } from "zod";

const id = z.string().min(1).max(80);
const text = z.string().max(5000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optDate = z.union([date, z.literal("")]);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const pct = z.number().min(0).max(100);
const money = z.number().min(0).max(1e9);

export const GRADES = [
  ["A", 4, 90], ["A-", 3.7, 85], ["B+", 3.3, 80], ["B", 3, 75], ["B-", 2.7, 70], ["C+", 2.3, 65],
  ["C", 2, 60], ["C-", 1.7, 57], ["D+", 1.3, 55], ["D", 1, 52], ["D-", 0.7, 50], ["F", 0, 0],
] as const;
export const STAGES = ["Idea", "Reading", "Code", "Experiments", "Writing", "Submitted", "Under review", "Revision", "Accepted", "Rejected"];

/** What a course counts as in the degree, when you choose it yourself. */
const counts = z.enum(["core", "elective", "outside", "thesis", "none"]).optional();

// One schema per table. The same schemas check every backup before it is restored.
export const schemas = {
  documents: z.object({id, name:text, pdf:z.string().max(8000000).regex(/^JVBERi0[A-Za-z0-9+/]*={0,2}$/)}),
  journal: z.object({ id, owner: text, kind: z.enum(["attendance","profile","note","term","milestone","thesis","meeting","review","run","standing","decision","study","expense","publication","deck","resource","goal","funding","dataset","revision"]), fields: z.record(z.string().max(60), text) }),
  tasks: z.object({ id, title: text, date, done: z.boolean(), paperId: z.string() }),
  events: z.object({
    id, kind: z.enum(["meeting", "exam", "duty", "assignment"]), title: text, date, time, place: text,
    owner: z.string(), done: z.boolean(),
  }),
  papers: z.object({ id, title: text, stage: z.number().int().min(0).max(9), code: pct, writing: pct, due: optDate, touched: date }),
  groups: z.object({
    id, name: text, topic: text, defense: optDate, plan: text, touched: date,
    members: z.array(z.object({ name: text, email: text })).max(50),
  }),
  groupTasks: z.object({ id, groupId: id, title: text, who: text, done: z.boolean(), carried: z.boolean() }),
  logs: z.object({ id, owner: id, date, text, at: z.number() }),
  steps: z.object({ id, title: text, done: z.boolean(), order: z.number() }),
  experiments: z.object({ id, title: text, settings: text, result: text, date, score: z.number().min(-1e9).max(1e9).optional() }),
  chapters: z.object({ id, title: text, progress: pct, order: z.number() }),
  links: z.object({ id, title: text, url: text }),
  slots: z.object({ id, once:date.optional(),skip:text.optional(),termId: id.optional(), courseId: id.optional(), title: text, day: z.number().int().min(0).max(6), start: time, end: time, place: text, kind: z.enum(["class", "consultation"]) }),
  courses: z.object({
    id, code: text, name: text, credits: z.number().min(0).max(30), grade: z.enum(GRADES.map((g) => g[0]) as [string, ...string[]]),
    finished: z.boolean(), semester: text, counts,
    items: z.array(z.object({ name: text, raw: text.optional(), maxRaw: z.number().positive().optional(), best: z.number().int().positive().optional(), minimum: pct.optional(), outOf: z.number().min(0).max(100), got: z.number().min(0).max(100).nullable() })).max(40),
  }),
  bills: z.object({ id, name: text, credits: z.number().min(0).max(60), perCredit: money, waiver: pct, semesterFee: money, other: money, order: z.number() }),
  payments: z.object({ id, billId: id, amount: money, date, note: text }),
  dates: z.object({ id, title: text, date }),
  // Sections you might take next semester.
  options: z.object({
    id, code: text, name: text, teacher: text, prerequisites:text.optional(), credits: z.number().min(0).max(30), must: z.boolean(),
    meets: z.array(z.object({ day: z.number().int().min(0).max(6), start: time, end: time, room: text })).min(1).max(14),
  }),
  // What was finished and when, for the group report and the semester review.
  history: z.object({ id, date, kind: z.enum(["task", "stage"]), owner: id, who: text, title: text, from: z.number().int().min(0).max(9).optional(), to: z.number().int().min(0).max(9).optional() }),
  // The degree, the courses still to come, and papers to read.
  degree: z.object({ id: z.literal("main"), program: z.enum(["ds", "cyber", "cse", "meng", "other"]), name: text, total: z.number().min(0).max(300), goal: z.number().min(0).max(4) }),
  plans: z.object({ id, code: text, name: text, credits: z.number().min(0).max(30), semester: text, counts }),
  readings: z.object({ id, title: text, authors: text, year: text, url: text, /** A paper, “thesis” or nothing. */ paperId: z.string(), read: z.boolean(), readOn: optDate, note: text, added: date }),
  settings: z.object({
    id: z.literal("main"), theme: z.enum(["system", "light", "dark"]), accent: z.enum(ACCENTS),
    hidden: z.array(z.string()).max(40), lastBackup: optDate, started: date,
    reminders: z.boolean(), dayBefore: time,
  }),
};
export type Table = keyof typeof schemas;
export type Row<T extends Table> = z.infer<(typeof schemas)[T]>;
export const TABLES = Object.keys(schemas) as Table[];
export type Data = { [T in Table]: Row<T>[] };
export type Settings = Row<"settings">;
export const emptyData = () => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Data;

/** Tables added after version 1.0, with the version of the storage that brought them. Older backups do not have them. */
export const SINCE: Partial<Record<Table, number>> = { documents: 5, journal: 4, options: 2, history: 2, degree: 3, plans: 3, readings: 3 };
const shape = Object.fromEntries(TABLES.map((t) => { const rows = z.array(schemas[t]).max(20000); return [t, SINCE[t] ? rows.default([]) : rows]; })) as unknown as { [T in Table]: z.ZodArray<(typeof schemas)[T]> };
export const Backup = z.object({ app: z.literal("UpGrade"), version: z.union([z.literal(1),z.literal(2)]), savedAt: z.string(), data: z.object(shape) });

export const SECTIONS: [string, string][] = [
  ["papers", "Papers and projects"], ["groups", "Research groups"], ["thesis", "Thesis"], ["reading", "Reading list"],
  ["week", "Weekly routine"], ["assignments", "Assignments"], ["exams", "My exams"], ["duties", "Exam duties"],
  ["grades", "Marks and CGPA"], ["tuition", "Tuition"], ["calendar", "Academic calendar"], ["degree", "Degree plan"], ["planner", "Semester planner"], ["review", "Semester review"],
];
export const newSettings = (today: string, hidden: string[] = []): Settings => ({
  id: "main", theme: "system", accent: "blue", hidden, lastBackup: "", started: today, reminders: true, dayBefore: "09:00",
});
