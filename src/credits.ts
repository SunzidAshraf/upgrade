import { cgpa, points } from "./logic";
import { GRADES, type Data, type Row } from "./model";

// Rules and courses from cse.bracu.ac.bd/postgraduate/program and the Fall 2026 course list, read in December 2026.
const DATA = "710 Advanced Artificial Intelligence|711 Advanced Machine Learning|713 Advanced Syntactic Pattern Recognition|716 Advanced Database Systems|717 Mathematical Programming|741 Advanced Cloud Computing|751 Advanced Natural Language Processing|752 Deep Neural Networks|753 Advanced Reinforcement Learning|754 Deep Learning for Computer Vision|755 Generative Machine Learning|756 Probabilistic Graphical Models|757 Machine Learning Systems Design|758 Data Mining|759 AI in Healthcare and Medicine|761 Big Data Analytics|762 Fairness, Ethics, and Explainability in AI|763 Advanced Bioinformatics";
const CYBER = "707 Distributed Computing Systems|721 Introduction to Cryptography|722 Applied Cryptography|723 Web Security|724 Ethical Hacking|725 Cybersecurity Policy and Risk Management|726 Information Assurance and Human Factors|727 Digital Forensics|728 Privacy Enhancing Technologies|729 Blockchain and Distributed Ledger|730 Threat Intelligence and Incident Response|771 Economics of Cybersecurity|772 Secure Programming|773 Usable Security and Privacy|774 Malware Analysis";
const GENERAL = "705 Computer Communications and Networks|706 Advanced Parallel Algorithm|708 Graph Theory|709 Computational Geometry|715 Neural Networks and Fuzzy System|718 Petri-Net Theory and System Modeling|720 Computer Graphics and Animation|731 HCI and Design|732 Advanced Quantum Computing|799A Gamification|799B Network Science";
const BUSINESS = "BUS524 Quantitative Techniques in Business Operations|BUS528 Management Information Systems|BUS620 Business Research Methods and Data Analytics|ITM630 Technology Management and Innovation|ITM652 Digital Media Analytics|ITM653 Managing Disruptive Technologies|ITM655 Digital Transformation|OPN623 Project Management|OPN632 Forecasting and Data Analysis";

type Area = "Data Science" | "Cybersecurity" | "General" | "Business School" | "Required" | "Thesis" | "Project";
export type Listed = { code: string; name: string; area: Area; credits: number };
const list = (s: string, area: Area): Listed[] => s.split("|").map((x) => { const i = x.indexOf(" "), c = x.slice(0, i); return { code: /^\d/.test(c) ? `CSE${c}` : c, name: x.slice(i + 1), area, credits: 3 }; });
const COURSES = [...list(DATA, "Data Science"), ...list(CYBER, "Cybersecurity"), ...list(GENERAL, "General"), ...list(BUSINESS, "Business School")];

export type Kind = "core" | "elective" | "outside" | "thesis" | "none";
type Program = { name: string; parts: [Exclude<Kind, "outside" | "none">, string, number][]; own?: Area };
export const PROGRAMS: Record<Row<"degree">["program"], Program> = {
  ds: { name: "M.Sc. in CSE, Data Science", own: "Data Science", parts: [["core", "Research Methodology", 3], ["elective", "Electives", 21], ["thesis", "Thesis", 12]] },
  cyber: { name: "M.Sc. in CSE, Cybersecurity", own: "Cybersecurity", parts: [["core", "Research Methodology", 3], ["elective", "Electives", 21], ["thesis", "Thesis", 12]] },
  cse: { name: "M.Sc. in CSE", parts: [["core", "Research Methodology", 3], ["elective", "Electives", 21], ["thesis", "Thesis", 12]] },
  meng: { name: "M.Engg. in CSE", parts: [["elective", "Courses", 30], ["thesis", "Project", 6]] },
  other: { name: "Another degree", parts: [["elective", "Courses", 0]] },
};
const MAX_OUTSIDE = 2;
export const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const partsOf = (g: Row<"degree">) => PROGRAMS[g.program].parts.map(([k, n, need]) => [k, n, g.program === "other" ? g.total : need] as const);

/** What a course counts as. A choice made by hand wins over the lists. */
export function kindOf(g: Row<"degree">, code: string, chosen?: Kind): Kind {
  if (chosen) return chosen;
  if (g.program === "other") return "elective";
  const c = plain(code), area = COURSES.find((x) => x.code === c)?.area, n = Number(c.match(/^(?:CSE|STA)(\d{3})/)?.[1]);
  if (n && n < 500) return "none"; // courses to catch up on give no credits
  if (g.program === "meng") return c.startsWith("CSE798") ? "thesis" : c.startsWith("CSE700") ? "none" : "elective";
  if (c === "CSE791") return "core";
  if (c.startsWith("CSE700")) return "thesis";
  if (c.startsWith("CSE798")) return "none";
  const { own } = PROGRAMS[g.program];
  return own ? (area === own ? "elective" : "outside") : area === "Business School" ? "outside" : "elective";
}
/** Courses to choose from, the most useful ones first. */
export function catalogue(g: Row<"degree">): Listed[] {
  if (g.program === "other") return [];
  const { own } = PROGRAMS[g.program], first: Listed[] = g.program === "meng" ? [{ code: "CSE791", name: "Research Methodology and Seminar", area: "General", credits: 3 }, { code: "CSE798", name: "Project", area: "Project", credits: 6 }]
    : [{ code: "CSE791", name: "Research Methodology and Seminar", area: "Required", credits: 3 }, { code: "CSE700", name: "Thesis", area: "Thesis", credits: 12 }];
  return [...first, ...COURSES.filter((c) => c.area === own), ...COURSES.filter((c) => c.area !== own)];
}

const SEASONS = ["Spring", "Summer", "Fall"];
/** Puts semester names in order. Names without a season and year have no place in time. */
export const rank = (name: string) => { const m = name.match(/(spring|summer|fall)\D*(\d{4})/i); return m ? Number(m[2]) * 3 + SEASONS.findIndex((s) => s.toLowerCase() === m[1].toLowerCase()) : null; };
/** The semester a day falls in, and the ones after it. */
export function semestersFrom(today: string, count = 9) {
  const [y, m] = today.split("-").map(Number), start = y * 3 + Math.floor((m - 1) / 4);
  return Array.from({ length: count }, (_, i) => `${SEASONS[(start + i) % 3]} ${Math.floor((start + i) / 3)}`);
}

export type Item = { id: string; from: "courses" | "plans"; code: string; name: string; credits: number; semester: string; state: "done" | "now" | "plan"; grade: string; failed: boolean; kind: Kind; /** Credits that count towards the degree. */ counted: number };
export function tally(d: Data, g: Row<"degree">) {
  const items: Item[] = [
    ...d.courses.map((c): Item => ({ id: c.id, from: "courses", code: c.code, name: c.name, credits: c.credits, semester: c.semester, state: c.finished ? "done" : "now", grade: c.grade, failed: c.finished && c.grade === "F", kind: kindOf(g, c.code, c.counts), counted: 0 })),
    ...d.plans.map((p): Item => ({ id: p.id, from: "plans", code: p.code, name: p.name, credits: p.credits, semester: p.semester, state: "plan", grade: "", failed: false, kind: kindOf(g, p.code, p.counts), counted: 0 })),
  ];
  // Finished courses take their place first, then the ones you take now, then the plan in time order.
  const order = { done: 0, now: 1, plan: 2 }, when = (i: Item) => rank(i.semester) ?? 1e6;
  items.sort((a, b) => order[a.state] - order[b.state] || when(a) - when(b) || a.code.localeCompare(b.code));
  // The same course counts once, apart from a thesis taken in parts.
  let outside = 0;
  const seen = new Set<string>(), again = new Set<Item>();
  for (const i of items) { if (i.failed || i.kind === "thesis") continue; const c = plain(i.code) || i.code; if (seen.has(c)) again.add(i); else seen.add(c); }
  const parts = partsOf(g).map(([key, name, need]) => {
    const p = { key, name, need, done: 0, now: 0, plan: 0 };
    for (const i of items) {
      if (i.failed || again.has(i) || (i.kind === "outside" ? "elective" : i.kind) !== key) continue;
      if (i.kind === "outside" && ++outside > MAX_OUTSIDE) continue;
      i.counted = Math.max(0, Math.min(i.credits, need - p.done - p.now - p.plan));
      p[i.state] += i.counted;
    }
    return p;
  });
  const sum = (k: "done" | "now" | "plan") => parts.reduce((a, p) => a + p[k], 0), total = parts.reduce((a, p) => a + p.need, 0);
  return { items, parts, outside, total, done: sum("done"), now: sum("now"), plan: sum("plan"), left: total - sum("done") - sum("now") - sum("plan") };
}

const two = (n: number, up: boolean) => ((up ? Math.ceil(n * 100 - 1e-6) : Math.floor(n * 100 + 1e-6)) / 100).toFixed(2);
/** What the grades still to come must be for the CGPA you want. */
export function goalNeeds(d: Data, g: Row<"degree">) {
  const graded = d.courses.filter((c) => c.finished && kindOf(g, c.code, c.counts) !== "none"), { total, done } = tally(d, g);
  const had = graded.reduce((a, c) => a + c.credits, 0), got = graded.reduce((a, c) => a + c.credits * points(c.grade), 0), left = Math.max(0, total - done);
  const need = left ? (g.goal * (had + left) - got) / left : 0, best = had + left ? (got + 4 * left) / (had + left) : 0, now = cgpa(graded), goal = g.goal.toFixed(2);
  const enough = GRADES.slice().reverse().find((x) => x[1] >= need - 1e-9 && x[0] !== "F")?.[0] ?? "A";
  const [head, text] = !total ? ["Add the credits of your degree first", ""]
    : !left ? [now! >= g.goal - 1e-9 ? "You reached your goal" : `You finished on ${two(now!, false)}`, ""]
    : need > 4 + 1e-9 ? [`${goal} is out of reach now`, `With an A in everything left, you finish on ${two(best, false)}.`]
    : need > 4 - 1e-9 ? ["You need an A in everything", `That is 90 marks or more, for the ${left} credits still to finish.`]
    : need <= 0.7 ? ["Your goal is safe", `Pass the ${left} credits that are left.`]
    : [`${enough} in everything left is enough`, `You need ${two(need, true)} on average over the ${left} credits still to finish.`];
  return { now, need, best, left, head, text };
}

export type Rule = { title: string; sub: string; state: "ok" | "warn" | "todo" };
export function rules(d: Data, g: Row<"degree">): Rule[] {
  if (g.program === "other") return [];
  const { items, outside } = tally(d, g), out: Rule[] = [], own = PROGRAMS[g.program].own;
  if (g.program !== "meng") {
    out.push({ title: own ? `At most ${MAX_OUTSIDE} electives from outside ${own}` : `At most ${MAX_OUTSIDE} electives from the Business School`, sub: outside > MAX_OUTSIDE ? `You have ${outside}, so ${outside - MAX_OUTSIDE} will not count` : outside ? `${outside} of ${MAX_OUTSIDE} used` : "None so far", state: outside > MAX_OUTSIDE ? "warn" : "ok" });
    // The first half of the thesis, CSE700A, has no such rule.
    const core = items.filter((i) => plain(i.code) === "CSE791" && !i.failed)[0], thesis = items.filter((i) => plain(i.code).startsWith("CSE700") && plain(i.code) !== "CSE700A" && !i.failed)[0];
    const a = core && rank(core.semester), b = thesis && rank(thesis.semester), title = "CSE791 before the thesis";
    out.push(core?.state === "done" ? { title, sub: "CSE791 is finished", state: "ok" }
      : !core ? { title, sub: thesis ? `Add CSE791 before ${thesis.code}` : "Neither is in your plan yet", state: thesis ? "warn" : "todo" }
      : !thesis ? { title, sub: core.state === "now" ? "You are taking CSE791 now" : `CSE791 is planned for ${core.semester}`, state: "ok" }
      : thesis.state !== "plan" || (core.state === "plan" && a != null && b != null && b <= a) ? { title, sub: `Finish CSE791 in a semester before ${thesis.code}`, state: "warn" }
      : { title, sub: core.state === "now" ? `You are taking it now. ${thesis.code} comes after` : `${core.semester}, then ${thesis.semester}`, state: "ok" });
  }
  const work = d.courses.filter((c) => c.finished && !["thesis", "none"].includes(kindOf(g, c.code, c.counts))), avg = cgpa(work), fails = d.courses.filter((c) => c.finished && c.grade === "F").length;
  out.push({ title: "Coursework average of 2.65 or more", sub: avg === null ? "No finished courses yet" : `${two(avg, false)} now`, state: avg === null ? "todo" : avg >= 2.65 - 1e-9 ? "ok" : "warn" });
  if (fails) out.push({ title: "Fewer than 3 F grades", sub: `${fails} so far. With 3, BRACU does not let you continue`, state: "warn" });
  return out;
}
