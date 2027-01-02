import { occurrences } from "./academic";
import { iso, addDays, daysBetween, dayLabel, clock, minutes, monthShort, parse } from "./dates";
import { GRADES, type Data, type Row } from "./model";

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const points = (grade: string) => GRADES.find((g) => g[0] === grade)?.[1] ?? 0;

export function marks(course: Row<"courses">) {
  let got = 0, done = 0, planned = 0;
  for (const i of course.items) {
    planned += i.outOf;
    if (i.got !== null) { got += i.got; done += i.outOf; }
  }
  const lost = done - got, left = 100 - done, need = left > 0 ? ((90 - got) / left) * 100 : 0;
  // Round up, so the shown figure is always enough to reach 90.
  const shown = Math.ceil(need * 10 - 1e-9) / 10;
  const message =
    done === 0 ? "No marks yet. Aim for 90%"
    : left <= 0 ? (got >= 90 ? "You reached an A" : `You finished on ${round1(got)}`)
    : need > 100 ? "An A is out of reach now"
    : need <= 0 ? "An A is already safe"
    : `Need ${shown}% on the rest for an A`;
  return { got, done, lost, planned, canLose: 10 - lost, message };
}
/** Credit-weighted average, or null when there are no credits. */
export function cgpa(courses: Row<"courses">[]) {
  const credits = courses.reduce((a, c) => a + c.credits, 0);
  return credits ? courses.reduce((a, c) => a + c.credits * points(c.grade), 0) / credits : null;
}
export function bill(b: Row<"bills">, payments: Row<"payments">[]) {
  const tuition = b.credits * b.perCredit, discount = (tuition * b.waiver) / 100;
  const total = Math.round(tuition - discount + b.semesterFee + b.other);
  const paid = payments.filter((p) => p.billId === b.id).reduce((a, p) => a + p.amount, 0);
  return { total, paid, discount, left: Math.max(0, total - paid), extra: Math.max(0, paid - total) };
}
export const progress = (steps: Row<"steps">[]) => (steps.length ? Math.round((steps.filter((s) => s.done).length / steps.length) * 100) : 0);
export const byTime = (a: Row<"events">, b: Row<"events">) => (a.date + a.time).localeCompare(b.date + b.time);
/** The earliest meeting that has not been finished yet, even when its time has passed. */
export const nextMeeting = (events: Row<"events">[], owner: string) =>
  events.filter((e) => e.kind === "meeting" && e.owner === owner && !e.done).sort(byTime)[0] as Row<"events"> | undefined;
export const idleDays = (touched: string, today: string) => Math.max(0, daysBetween(touched, today));
export const NUDGE = 30;
export const backupDue = (lastBackup: string, started: string, today: string) => daysBetween(lastBackup || started, today) >= 14;

export function summary(d: Data, group: Row<"groups">, today: string) {
  const last = d.logs.filter((l) => l.owner === group.id).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)[0];
  const open = d.groupTasks.filter((t) => t.groupId === group.id && !t.done);
  const next = nextMeeting(d.events, group.id);
  return [
    group.topic ? `${group.name}: ${group.topic}` : group.name, "",
    `Last meeting: ${last ? `${dayLabel(last.date, today)}. ${last.text}` : "none yet"}`, "",
    "Tasks:", ...(open.length ? open.map((t) => `- ${t.title} (${t.who})`) : ["- none"]), "",
    `Next meeting: ${next ? `${dayLabel(next.date, today)}, ${clock(next.time)}` : "not set"}`,
    ...(group.plan ? [`Plan: ${group.plan}`] : []),
  ].join("\n");
}

export type Reminder = { title: string; body: string; at?: Date; weekly?: { weekday: number; hour: number; minute: number } };
const KIND = { meeting: "Meeting", exam: "Exam", duty: "Exam duty", assignment: "Due" };
export const eventTitle = (e: Row<"events">, d: Data) => {
  if (e.kind !== "meeting") return e.title;
  const g = d.groups.find((x) => x.id === e.owner), p = d.papers.find((x) => x.id === e.owner);
  if (g) return `${g.name} meeting`;
  if (p) return `Meeting: ${p.title}`;
  if (e.owner === "thesis") return "Thesis meeting";
  return e.title || "Meeting";
};
/** True when the section this event belongs to is switched on. */
export const eventShown = (e: Row<"events">, d: Data, hidden: string[]) => {
  if (e.kind === "exam") return !hidden.includes("exams");
  if (e.kind === "duty") return !hidden.includes("duties");
  if (e.kind === "assignment") return !hidden.includes("assignments");
  if (e.owner === "thesis") return !hidden.includes("thesis");
  if (d.groups.some((g) => g.id === e.owner)) return !hidden.includes("groups");
  if (d.papers.some((p) => p.id === e.owner)) return !hidden.includes("papers");
  return true;
};
/** Exams and assignments: the day before. Classes: an hour before. Meetings and duties: both. */
export function reminders(d: Data, now: Date): Reminder[] {
  const s = d.settings[0];
  if (!s?.reminders) return [];
  const out: Reminder[] = [];
  const once: Reminder[] = [];
  if (!s.hidden.includes("week"))
    for (const c of d.slots) {
      if (c.termId || c.once || c.skip) {
        for (const day of occurrences(d,c,iso(now),addDays(iso(now),365)))
          once.push({ title:c.title, body:[clock(c.start),c.place].filter(Boolean).join(" · "), at:new Date(+parse(day,c.start)-3600000) });
        continue;
      }
      let m = minutes(c.start) - 60, day = c.day;
      if (m < 0) { m += 1440; day = (day + 6) % 7; }
      out.push({ title: c.title, body: `Starts at ${clock(c.start)}${c.place ? `. ${c.place}` : ""}`, weekly: { weekday: day + 1, hour: Math.floor(m / 60), minute: m % 60 } });
    }
  for (const e of d.events) {
    if (e.done || !eventShown(e, d, s.hidden)) continue;
    const title = eventTitle(e, d), where = e.place ? `. ${e.place}` : "", start = parse(e.date, e.time);
    once.push({ title: `Tomorrow: ${title}`, body: `${KIND[e.kind]}, ${clock(e.time)}${where}`, at: parse(addDays(e.date, -1), s.dayBefore) });
    if (e.kind === "meeting" || e.kind === "duty") once.push({ title, body: `Starts at ${clock(e.time)}${where}`, at: new Date(start.getTime() - 36e5) });
  }
  for(const {kind,fields:v} of d.journal){
    const day=kind==="funding"&&v.status==="Pending"&&!s.hidden.includes("tuition")?v.date:
      kind==="publication"&&!s.hidden.includes("thesis")?v.deadline:
      kind==="revision"&&v.status!=="Ready"&&!s.hidden.includes("grades")?v.date:"";
    if(!day)continue;
    for(const days of [1,3])once.push({title:v.title,body:"Due in "+days+(days===1?" day":" days"),at:parse(addDays(day,-days),s.dayBefore)});
  }
  // Android allows 500 alarms per app. Keep the soonest ones; the rest are set when the app is next opened.
  return [...out, ...once.filter((r) => r.at! > now).sort((a, b) => +a.at! - +b.at!)].slice(0, 400);
}

const many = (n: number, word: string, more = `${word}s`) => (n ? `${n} ${n === 1 ? word : more}` : "");
/** What each of the next weeks holds, Sunday to Saturday. The first one starts today. */
export function weeksAhead(d: Data, today: string, hidden: string[], count = 6) {
  const sunday = addDays(today, -parse(today).getDay());
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(sunday, i * 7), end = addDays(start, 6), from = i ? start : today;
    const l = d.events.filter((e) => !e.done && e.date >= from && e.date <= end && eventShown(e, d, hidden)), n = (k: string) => l.filter((e) => e.kind === k).length;
    const sameMonth = monthShort(start) === monthShort(end);
    return {
      name: i === 0 ? "This week" : i === 1 ? "Next week" : `${parse(start).getDate()}${sameMonth ? "" : ` ${monthShort(start)}`} to ${parse(end).getDate()} ${monthShort(end)}`,
      total: l.length,
      text: [many(n("exam"), "exam"), many(n("assignment"), "deadline"), many(n("meeting"), "meeting"), many(n("duty"), "exam duty", "exam duties")].filter(Boolean).join(", ") || "Nothing planned",
    };
  });
}
