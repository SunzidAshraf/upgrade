import { fullDay } from "./dates";
import { cgpa, marks, round1 } from "./logic";
import { STAGES, type Data, type Row } from "./model";

/** A one-page report. The same content is shown, copied as text and saved as a page. */
export type Doc = { title: string; sub: string; parts: { title: string; rows: [string, string?][]; none?: string }[] };
export const docText = (d: Doc) => [d.title, d.sub, ...d.parts.flatMap((p) => ["", p.title, ...(p.rows.length ? p.rows.map(([a, b]) => `- ${a}${b ? `: ${b}` : ""}`) : [p.none ?? "Nothing"])])].join("\n");
export const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\n/g, "<br>");
export const docPage = (d: Doc) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${html(d.title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#17191c}h1{margin:0;font-size:28px}h2{font-size:18px;margin:28px 0 6px}p{margin:0;color:#5c6066}table{width:100%;border-collapse:collapse}td{padding:8px 0;border-top:1px solid #ddd;vertical-align:top}td+td{text-align:right;padding-left:16px}@media print{body{margin:0 auto}}</style><h1>${html(d.title)}</h1><p>${html(d.sub)}</p>${d.parts.map((p) => `<h2>${html(p.title)}</h2>${p.rows.length ? `<table>${p.rows.map(([a, b]) => `<tr><td>${html(a)}</td><td>${html(b ?? "")}</td></tr>`).join("")}</table>` : `<p>${html(p.none ?? "Nothing")}</p>`}`).join("")}</html>`;

const inside = (date: string, from: string, to: string) => date >= from && date <= to;
const range = (from: string, to: string) => `${fullDay(from)} to ${fullDay(to)}`;

/** Who finished what in a research group. Emails are left out. */
export function groupReport(d: Data, g: Row<"groups">, from: string, to: string): Doc {
  const done = d.history.filter((h) => h.kind === "task" && h.owner === g.id && inside(h.date, from, to)).sort((a, b) => a.date.localeCompare(b.date)), open = d.groupTasks.filter((t) => t.groupId === g.id && !t.done);
  const logs = d.logs.filter((l) => l.owner === g.id && inside(l.date, from, to)).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  const people = [...new Set([...g.members.map((m) => m.name), ...done.map((h) => h.who), ...open.map((t) => t.who)])];
  return {
    title: `${g.name} report`, sub: [g.topic, range(from, to)].filter(Boolean).join(". "),
    parts: [
      { title: "Who did what", none: "No members yet.", rows: people.map((p) => { const n = done.filter((h) => h.who === p).length, o = open.filter((t) => t.who === p), late = o.filter((t) => t.carried).length; return [p, [...(n ? [`${n} finished`] : []), ...(o.length ? [`${o.length} open`] : []), ...(late ? [`${late} carried over`] : [])].join(", ") || "No tasks"]; }) },
      { title: "Finished tasks", none: "None in this time.", rows: done.map((h) => [h.title, `${h.who}, ${fullDay(h.date)}`]) },
      { title: "Open tasks", none: "None.", rows: open.map((t) => [t.title, t.who + (t.carried ? ", carried over" : "")]) },
      { title: "Meetings and notes", none: "None in this time.", rows: logs.map((l) => [l.text, fullDay(l.date)]) },
    ],
  };
}

/** The semester on one page. */
export function semesterReview(d: Data, semester: string, from: string, to: string, today: string, shown: (s: string) => boolean): Doc {
  const courses = d.courses.filter((c) => c.semester === semester), gpa = cgpa(courses), over = courses.length > 0 && courses.every((c) => c.finished), hit = <T extends { date: string }>(l: T[]) => l.filter((x) => inside(x.date, from, to));
  const moves = hit(d.history).filter((h) => h.kind === "stage" && h.from !== undefined && h.to !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  const papers = [...new Set(moves.map((m) => m.owner))].map((id): [string, string] => { const l = moves.filter((m) => m.owner === id); return [d.papers.find((p) => p.id === id)?.title ?? l[0].title, `${STAGES[l[0].from!]} to ${STAGES[l[l.length - 1].to!].toLowerCase()}`]; });
  const runs = hit(d.experiments), ids = new Set(d.groups.map((g) => g.id)), logs = hit(d.logs), paid = hit(d.payments).reduce((a, p) => a + p.amount, 0);
  const counts: [string, string][] = [
    ["Tasks done", String(hit(d.tasks).filter((t) => t.done).length)],
    ...(shown("assignments") ? [["Assignments handed in", String(hit(d.events).filter((e) => e.kind === "assignment" && e.done).length)] as [string, string]] : []),
    ...(shown("exams") ? [["Exams taken", String(hit(d.events).filter((e) => e.kind === "exam" && e.date < today).length)] as [string, string]] : []),
    ...(shown("duties") ? [["Exam duties", String(hit(d.events).filter((e) => e.kind === "duty" && e.date < today).length)] as [string, string]] : []),
    ...(shown("groups") ? [["Group meetings and notes", String(logs.filter((l) => ids.has(l.owner)).length)], ["Group tasks finished", String(hit(d.history).filter((h) => h.kind === "task").length)]] as [string, string][] : []),
    ...(shown("thesis") ? [["Thesis meetings and notes", String(logs.filter((l) => l.owner === "thesis").length)], ["Experiments run", String(runs.length)]] as [string, string][] : []),
    ...(shown("reading") ? [["Papers read", String(d.readings.filter((r) => r.read && inside(r.readOn, from, to)).length)] as [string, string]] : []),
    ...(shown("tuition") ? [["Tuition paid", `Tk ${Math.round(paid).toLocaleString("en-US")}`] as [string, string]] : []),
  ];
  return {
    title: semester ? `${semester} in review` : "Semester in review", sub: range(from, to),
    parts: [
      ...(shown("grades") ? [{ title: gpa === null ? "Courses" : `Courses, GPA ${gpa.toFixed(2)}${over ? "" : " if grades go as expected"}`, none: "No courses in this semester.", rows: courses.map((c): [string, string] => { const m = marks(c); return [`${c.code} ${c.name}`.trim(), `${c.grade}${m.done ? `, ${round1(m.got)} of ${round1(m.done)} marks` : ""}`]; }) }] : []),
      ...(shown("papers") ? [{ title: "Papers that moved", none: "No paper changed stage in this time.", rows: papers }] : []),
      { title: "In numbers", none: "Nothing recorded in this time.", rows: counts.filter(([, n]) => n !== "0" && n !== "Tk 0") },
    ],
  };
}

type Run = Row<"experiments">;
export const tex = (s: string) => s.replace(/\\/g, "\u0000").replace(/([%&_#${}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}").replace(/\^/g, "\\textasciicircum{}").replace(/\u0000/g, "\\textbackslash{}");
export const oneLine = (s: string) => s.split(/\s*\n\s*/).filter(Boolean).join(", ");
/** The best runs, by score. Several can share it. */
const bestOf = (runs: Run[], low: boolean) => { const v = runs.flatMap((r) => (r.score === undefined ? [] : [r.score])); return v.length ? (low ? Math.min(...v) : Math.max(...v)) : null; };
export function latexTable(runs: Run[], measure: string, low: boolean) {
  const best = bestOf(runs, low), b = (s: string, on: boolean) => (on ? `\\textbf{${s}}` : s);
  return ["\\begin{table}[ht]", "\\centering", "\\begin{tabular}{lp{7cm}r}", "\\hline", `Run & Settings & ${tex(measure)} \\\\`, "\\hline",
    ...runs.map((r) => { const on = r.score !== undefined && r.score === best; return `${b(tex(r.title), on)} & ${tex(oneLine(r.settings))} & ${r.score === undefined ? "--" : b(String(r.score), on)} \\\\`; }),
    "\\hline", "\\end{tabular}", "\\caption{Results of the experiments. The best run is in bold.}", "\\label{tab:experiments}", "\\end{table}"].join("\n");
}
export function wordTable(runs: Run[], measure: string, low: boolean) {
  const best = bestOf(runs, low), cell = (t: string, s: string, on = false) => `<${t} style="border:1px solid #999;padding:4px 8px;text-align:left">${on ? `<b>${html(s)}</b>` : html(s)}</${t}>`;
  const rows = runs.map((r) => [r.title, oneLine(r.settings), r.score === undefined ? "–" : String(r.score)]);
  return {
    html: `<table style="border-collapse:collapse"><tr>${["Run", "Settings", measure].map((h) => cell("th", h)).join("")}</tr>${rows.map((r, i) => { const on = runs[i].score !== undefined && runs[i].score === best; return `<tr>${cell("td", r[0], on)}${cell("td", r[1])}${cell("td", r[2], on)}</tr>`; }).join("")}</table>`,
    text: [["Run", "Settings", measure], ...rows].map((r) => r.join("\t")).join("\n"),
  };
}
/** Compares settings written like “10 epochs, batch 32”. The words are the setting and the number is its value. */
export function compareRuns(a: Run, b: Run) {
  const read = (s: string) => new Map(s.split(/[,;\n]+(?!\d{3}\b)/).map((x) => x.trim()).filter(Boolean).map((x) => [x.toLowerCase().replace(/[-+]?\d[\d.]*(?:e[-+]?\d+)?%?/g, "#").replace(/\s+/g, " "), x]));
  const A = read(a.settings), B = read(b.settings), both = [...A.keys()].filter((k) => B.has(k)), same = both.filter((k) => A.get(k)!.toLowerCase() === B.get(k)!.toLowerCase());
  return { changed: both.filter((k) => !same.includes(k)).map((k) => [A.get(k)!, B.get(k)!]), onlyA: [...A.keys()].filter((k) => !B.has(k)).map((k) => A.get(k)!), onlyB: [...B.keys()].filter((k) => !A.has(k)).map((k) => B.get(k)!), same: same.map((k) => A.get(k)!) };
}
/** “Accuracy 73.8%” suggests the measure is Accuracy (%). */
export const guessMeasure = (runs: Run[]) => { for (const r of runs) { const m = r.result.match(/([A-Za-z][A-Za-z0-9@ -]{1,24}?)\s*[:=]?\s*\d+(?:\.\d+)?\s*(%?)/); if (m && r.score !== undefined && r.result.includes(String(r.score))) return m[2] ? `${m[1]} (%)` : m[1]; } return "Score"; };
