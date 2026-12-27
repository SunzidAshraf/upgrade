import { clock, dayInline } from "./dates";
import { plain } from "./credits";
import { eventShown, eventTitle } from "./logic";
import type { Data, Table } from "./model";
import { cite } from "./cite";

export type Hit = { table: Table; id: string; group: string; title: string; sub: string; /** The part of a longer text around the match. */ text: string; to?: string; score: number; date: string };
/** Lower case, and é is found by e. Bangla and other scripts stay as they are. */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase();
export const terms = (q: string) => fold(q).split(/\s+/).filter(Boolean);
/** The part of a text around the first match. */
export function around(text: string, words: string[], size = 150) {
  const t = text.replace(/\s+/g, " ").trim(), low = fold(t), at = Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0), t.length);
  if (t.length <= size) return t;
  let from = at < size * 0.6 || at === t.length ? 0 : at - 40;
  if (from) from = t.indexOf(" ", from) + 1 || from;
  const end = from + size >= t.length ? t.length : t.lastIndexOf(" ", from + size);
  return `${from ? "…" : ""}${t.slice(from, end > from ? end : from + size)}${end < t.length ? "…" : ""}`;
}
/** Splits a text into parts that match and parts that don’t, to show why something was found. */
export function marked(text: string, words: string[]): [string, boolean][] {
  const low = fold(text), hit = new Array<boolean>(text.length).fill(false);
  if (low.length !== text.length) return [[text, false]];
  for (const w of words) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) hit.fill(true, i, i + w.length);
  const out: [string, boolean][] = [];
  for (let i = 0; i < text.length; i++) { const l = out[out.length - 1]; if (l && l[1] === hit[i]) l[0] += text[i]; else out.push([text[i], hit[i]]); }
  return out;
}
/** Finds every word you typed, anywhere in an entry. Hidden sections stay hidden. */
export function search(d: Data, q: string, today: string, hidden: string[]): Hit[] {
  const words = terms(q), out: Hit[] = [], shown = (s: string) => !hidden.includes(s), day = (x: string) => dayInline(x, today), all = fold(q.trim()).replace(/\s+/g, " ");
  if (!words.length) return out;
  /** `long` is shown when the match is in it; `more` is only searched. */
  const add = (table: Table, id: string, group: string, title: string, sub: string, x: { long?: string; more?: string; to?: string; date?: string; open?: boolean; /** Goes above everything else. */ first?: boolean } = {}) => {
    const t = fold(title), long = fold(x.long ?? ""), rest = `${t} ${fold(sub)} ${long} ${fold(x.more ?? "")}`;
    if (!words.every((w) => rest.includes(w))) return;
    const inTitle = words.every((w) => t.includes(w));
    out.push({ table, id, group, title, sub, to: x.to, date: x.date ?? "", text: words.some((w) => long.includes(w)) ? around(x.long!, words) : "", score: (x.first ? 5 : t.startsWith(all) ? 4 : t.includes(` ${all}`) ? 3 : inTitle ? 2 : 1) + (x.open ? 0.5 : 0) });
  };
  const paper = (id: string) => d.papers.find((p) => p.id === id)?.title, group = (id: string) => d.groups.find((g) => g.id === id)?.name, owner = (id: string) => (id === "thesis" ? "Thesis" : group(id) ?? paper(id) ?? "");
  const ownerShown = (id: string) => (id === "thesis" ? shown("thesis") : group(id) ? shown("groups") : paper(id) ? shown("papers") : true);
  for (const t of d.tasks) add("tasks", t.id, "Tasks", t.title, [t.done ? "Done" : day(t.date).replace(/^./, (c) => c.toUpperCase()), shown("papers") && paper(t.paperId)].filter(Boolean).join(", "), { date: t.date, open: !t.done });
  const KIND = { meeting: "", exam: "My exam", duty: "Exam duty", assignment: "Assignment" };
  for (const e of d.events) if (eventShown(e, d, hidden)) add("events", e.id, "Meetings, exams and deadlines", eventTitle(e, d), [KIND[e.kind], `${day(e.date)}, ${clock(e.time)}`].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase()), { long: e.place, date: e.date, open: !e.done && e.date >= today, to: e.kind !== "meeting" || !owner(e.owner) ? undefined : e.owner === "thesis" ? "thesis" : `${group(e.owner) ? "group" : "paper"}-${e.owner}` });
  if (shown("papers")) for (const p of d.papers) add("papers", p.id, "Papers and projects", p.title, p.due ? `Due ${day(p.due)}` : "", { to: `paper-${p.id}`, date: p.touched, open: p.stage < 8 });
  if (shown("groups")) {
    for (const g of d.groups) {
      add("groups", g.id, "Research groups", g.name, g.topic, { long: g.plan, to: `group-${g.id}`, date: g.touched, open: true });
      g.members.forEach((m, i) => add("groups", `${g.id}-${i}`, "Research groups", m.name, [g.name, m.email].filter(Boolean).join(", "), { to: `group-${g.id}`, date: g.touched, open: true }));
    }
    for (const t of d.groupTasks) if (group(t.groupId)) add("groupTasks", t.id, "Research groups", t.title, [group(t.groupId), t.who, t.done && "done"].filter(Boolean).join(", "), { to: `group-${t.groupId}`, open: !t.done });
  }
  for (const l of d.logs) if (ownerShown(l.owner)) add("logs", l.id, "Meeting notes", owner(l.owner) || "Note", day(l.date).replace(/^./, (c) => c.toUpperCase()), { long: l.text, date: l.date });
  if (shown("reading")) for (const r of d.readings) add("readings", r.id, "Reading list", r.title, [cite(r), owner(r.paperId)].filter(Boolean).join(". "), { long: r.note, more: r.authors, date: r.added, open: !r.read });
  if (shown("thesis")) {
    for (const s of d.steps) add("steps", s.id, "Thesis", s.title, s.done ? "Step, done" : "Step", { open: !s.done });
    for (const c of d.chapters) add("chapters", c.id, "Thesis", c.title, `Chapter, ${c.progress}% written`);
    for (const e of d.experiments) add("experiments", e.id, "Thesis", e.title, `Experiment, ${day(e.date)}`, { long: [e.settings, e.result].filter(Boolean).join(". "), date: e.date });
    for (const l of d.links) add("links", l.id, "Thesis", l.title, l.url);
  }
  // “cse 711” finds CSE711 too.
  const code = (c: string) => `${plain(c)} ${c.replace(/(\D)(\d)/, "$1 $2")}`;
  if (shown("grades")) for (const c of d.courses) add("courses", c.id, "Courses", `${c.code} ${c.name}`.trim(), `${c.semester}, ${c.finished ? c.grade : "taking now"}`, { more: `${code(c.code)} ${c.items.map((i) => i.name).join(" ")}`, open: !c.finished, first: plain(c.code) === plain(q), to: c.finished ? undefined : `course-${c.id}` });
  if (shown("degree")) for (const p of d.plans) add("plans", p.id, "Courses", `${p.code} ${p.name}`.trim(), `Planned for ${p.semester}`, { more: code(p.code) });
  if (shown("week")) for (const s of d.slots) add("slots", s.id, "Courses", s.title, [`${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][s.day]}, ${clock(s.start)}`, s.place].filter(Boolean).join(". "), { open: true });
  if (shown("planner")) for (const o of d.options) add("options", o.id, "Courses", `${o.code} ${o.name}`.trim(), ["In Plan a semester", o.teacher].filter(Boolean).join(", "), { more: code(o.code), to: "planner" });
  if (shown("calendar")) for (const x of d.dates) add("dates", x.id, "Academic calendar", x.title, day(x.date).replace(/^./, (c) => c.toUpperCase()), { date: x.date, open: x.date >= today });
  return out.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}
/** Hits under their headings, the heading with the best hit first. */
export const grouped = (l: Hit[]) => [...new Set(l.map((h) => h.group))].map((g) => ({ name: g, hits: l.filter((h) => h.group === g) }));
