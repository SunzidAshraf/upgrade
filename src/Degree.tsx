import { useState } from "react";
import { cgpa } from "./logic";
import { PROGRAMS, catalogue, goalNeeds, plain, rank, rules, semestersFrom, tally, type Item, type Kind } from "./credits";
import { COUNTS, CourseForm, Form } from "./forms";
import type { Row } from "./model";
import { uid } from "./store";
import { terms, fold } from "./find";
import { AddButton, Empty, Head, Icon, Link, List, Section, Title, useApp } from "./ui";

type Program = Row<"degree">["program"];
const GOALS = [4, 3.9, 3.8, 3.7, 3.5, 3.3, 3, 2.7, 2.5];
const courses = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

export const DegreeForm = ({ x }: { x?: Row<"degree"> }) => (
  <Form title={x ? "Edit your degree" : "Which degree?"} done={x ? "Saved" : "Degree plan ready"} fields={[
    { k: "program", label: "Degree", type: "select", value: x?.program ?? "ds", options: Object.entries(PROGRAMS).map(([k, p]) => [k, p.name]) },
    { k: "name", label: "What is it called?", value: x?.name, required: true, when: (v) => v.program === "other" },
    { k: "total", label: "Credits to finish it", type: "number", min: 1, max: 300, required: true, value: x?.program === "other" ? x.total : "", when: (v) => v.program === "other" },
    { k: "goal", label: "CGPA you want", type: "select", value: x?.goal ?? 4, options: [...new Set([...GOALS, x?.goal ?? 4])].sort((a, b) => b - a).map((g) => [String(g), g.toFixed(2)]) },
  ]} note="The M.Sc. and M.Engg. choices follow BRAC University’s rules. For any other degree, UpGrade counts the credits."
    check={(v) => (v.program === "other" && !(Number(v.total) > 0 && Number(v.total) <= 300) ? "Credits should be between 1 and 300." : undefined)}
    save={(w, v) => w.put("degree", { id: "main", program: v.program as Program, name: v.program === "other" ? v.name : "", total: v.program === "other" ? Number(v.total) : 36, goal: Number(v.goal) })}
    remove={x && { label: "Delete this plan and its planned courses", run: async (w) => { await w.del("degree", "main"); for (const p of await w.all("plans")) await w.del("plans", p.id); } }} />
);
const useSemesters = (also: string[] = []) => { const { today } = useApp(); return [...new Set([...also.filter(Boolean), ...semestersFrom(today)])].sort((a, b) => (rank(a) ?? 1e6) - (rank(b) ?? 1e6)); };
/** The semester after this one, or the last one that is already planned. */
const useNext = () => { const { d, today } = useApp(), planned = d.plans.map((p) => p.semester).filter((s) => rank(s) !== null).sort((a, b) => rank(a)! - rank(b)!); return planned.pop() ?? semestersFrom(today)[1]; };
export const PlanForm = ({ x, semester }: { x?: Row<"plans">; semester?: string }) => {
  const { d } = useApp(), next = useNext(), at = x?.semester ?? semester ?? next, all = useSemesters([at]), rules = d.degree[0]?.program !== "other";
  return <Form title={x ? "Planned course" : "New planned course"} fields={[
    { k: "code", label: "Code", required: true, half: true, value: x?.code }, { k: "credits", label: "Credits", type: "number", min: 0, max: 30, required: true, half: true, value: x?.credits ?? 3 },
    { k: "name", label: "Course name", value: x?.name }, { k: "semester", label: "Semester", type: "select", value: at, options: all.map((s) => [s, s]) },
    ...(rules ? [{ k: "counts", label: "Counts as", type: "select" as const, value: x?.counts ?? "", options: COUNTS }] : []),
  ]} check={(v) => (Number(v.credits) >= 0 && Number(v.credits) <= 30 ? undefined : "Credits should be between 0 and 30.")}
    save={(w, v) => w.put("plans", { id: x?.id ?? uid(), code: v.code.toUpperCase(), name: v.name, credits: Number(v.credits) || 0, semester: v.semester, ...(v.counts ? { counts: v.counts as Kind } : {}) })}
    remove={x && { label: "Remove from the plan", run: (w) => w.del("plans", x.id) }} />;
};
/** Tick courses from the university's list and put them in one semester. */
function PickCourses({ g }: { g: Row<"degree"> }) {
  const { d, act, open, close } = useApp(), next = useNext(), all = useSemesters([next]), thesis = tally(d, g).parts.find((p) => p.key === "thesis"), rest = thesis ? thesis.need - thesis.done - thesis.now - thesis.plan : 0, [semester, setSemester] = useState(next), [on, setOn] = useState<string[]>([]), [find, setFind] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const words = terms(find), list = catalogue(g).filter((c) => words.every((w) => fold(`${c.code} ${c.code.replace(/(\D)(\d)/, "$1 $2")} ${c.name} ${c.area}`).includes(w)));
  const big = (c: { area: string }) => c.area === "Thesis" || c.area === "Project";
  const have = (code: string) => { const c = d.courses.find((x) => plain(x.code) === code && !(x.finished && x.grade === "F")), p = d.plans.find((x) => plain(x.code) === code); return c ? (c.finished ? "Finished" : "Taking it now") : p ? `Planned for ${p.semester}` : ""; };
  const own = PROGRAMS[g.program].own, area = (a: string) => (a === "Required" ? "Required" : a === "Thesis" || a === "Project" ? `${courses(rest)}. To split it, add a part and change its credits` : own && a !== own ? `${a}, outside ${own}` : a);
  const save = async () => {
    if (!on.length) return setError("Tick at least one course.");
    if (busy) return;
    setBusy(true);
    const ok = await act(on.length === 1 ? "Course added to the plan" : `${on.length} courses added to the plan`, async (w) => { await Promise.all(catalogue(g).filter((c) => on.includes(c.code)).map((c) => w.put("plans", { id: uid(), code: c.code, name: c.name, credits: big(c) && rest > 0 ? rest : c.credits, semester }))); });
    setBusy(false); if (ok) close();
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(); }}><Title>Add to your plan</Title>
    <label className="f" htmlFor="sem">Semester<select id="sem" value={semester} onChange={(e) => setSemester(e.target.value)}>{all.map((s) => <option key={s}>{s}</option>)}</select></label>
    <label className="f" htmlFor="find">Find a course<input id="find" type="search" autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    <List>{list.map((c) => { const got = big(c) && rest > 0 ? "" : have(c.code), hit = on.includes(c.code); return <button type="button" className="row" role="checkbox" key={c.code} aria-checked={!!got || hit} disabled={!!got} onClick={() => { setError(""); setOn((o) => (o.includes(c.code) ? o.filter((x) => x !== c.code) : [...o, c.code])); }}><span className="box"><Icon n="check" /></span><span className="g"><h3>{c.code} {c.name}</h3><small>{got || area(c.area)}</small></span></button>; })}{!list.length && <div className="row m">No match in BRACU’s list.</div>}</List>
    <Link onClick={() => open(<PlanForm semester={semester} />)}>Add a course that isn’t listed</Link>
    {error && <p className="err" role="alert">{error}</p>}
    <div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn" disabled={busy}>{on.length ? `Add ${on.length}` : "Add"}</button></div></form>;
}

export function Degree() {
  const { d, open, act, today } = useApp(), g = d.degree[0];
  if (!g) return <><Head title="Degree plan" back="more" /><Empty>See what is done, what is left, and what you need for the CGPA you want. The rules of BRAC University’s M.Sc. and M.Engg. in CSE are built in.</Empty><p className="addlist"><button className="btn wide" onClick={() => open(<DegreeForm />)}>Choose your degree</button></p></>;
  const t = tally(d, g), need = goalNeeds(d, g), checks = rules(d, g), add = () => open(g.program === "other" ? <PlanForm /> : <PickCourses g={g} />);
  const of = (state: Item["state"]) => t.items.filter((i) => i.state === state), names = (l: Item[]) => [...new Set(l.map((i) => i.semester))], pc = (n: number) => `${t.total ? (n / t.total) * 100 : 0}%`;
  const edit = (i: Item) => open(i.from === "plans" ? <PlanForm x={d.plans.find((p) => p.id === i.id)} /> : <CourseForm x={d.courses.find((c) => c.id === i.id)} />);
  const why = (i: Item) => (i.failed ? "Take it again to get the credits" : i.kind === "none" ? "Gives no credits for this degree" : !i.counted ? "More than you need, so it doesn’t count" : i.kind === "outside" ? "Elective from outside" : i.kind === "core" ? "Required" : "");
  const rows = (l: Item[]) => <List>{l.map((i) => <button className="row" key={i.id} onClick={() => edit(i)}><span className="g"><h3>{i.code}</h3><small>{[i.name, why(i)].filter(Boolean).join(". ")}</small></span>{i.state === "done" ? <b>{i.grade}</b> : <span className="rel">{courses(i.credits)}</span>}</button>)}</List>;
  // Everything planned for a semester becomes a course you take now.
  const start = (s: string) => act(`${s} started`, async (w) => {
    const have = await w.all("courses");
    for (const p of (await w.all("plans")).filter((x) => x.semester === s)) {
      if (!have.some((c) => plain(c.code) === plain(p.code) && c.semester === s)) await w.put("courses", { id: uid(), code: p.code, name: p.name, credits: p.credits, grade: "A", finished: false, semester: s, items: [], ...(p.counts ? { counts: p.counts } : {}) });
      await w.del("plans", p.id);
    }
  });
  const sum = (l: Item[]) => l.reduce((a, i) => a + i.credits, 0), first = names(of("plan"))[0];
  return <><Head title="Degree plan" sub={g.name || PROGRAMS[g.program].name} back="more" right={<Link onClick={() => open(<DegreeForm x={g} />)}>Edit</Link>} /><div className="col split"><div className="col">
    <section className="card"><div className="h"><p className="m">Finished</p>{!t.plan && t.left > 0 && <Link onClick={add}>Plan courses</Link>}</div><p className="big">{t.done} of {t.total} credits</p>
      <div className="parts" role="img" aria-label={`${t.done} credits finished, ${t.now} this semester, ${t.plan} planned, ${t.left} not planned yet`}><i style={{ width: pc(t.done) }} /><i style={{ width: pc(t.now) }} /><i style={{ width: pc(t.plan) }} /></div>
      <ul className="keys"><li><i />{t.done} finished</li><li><i />{t.now} now</li><li><i />{t.plan} planned</li><li><i />{t.left} left to plan</li></ul></section>
    <section className="card"><p className="m">For a CGPA of {g.goal.toFixed(2)}{need.now !== null && `. You have ${need.now.toFixed(2)} now`}</p><h2 style={{ marginTop: 4 }}>{need.head}</h2>{need.text && <p style={{ marginTop: 4 }}>{need.text}</p>}</section>
    <Section title="What it takes"><List>{t.parts.map((p) => { const have = p.done + p.now + p.plan, gap = p.need - have; return <div className="row" key={p.key}><span className="g"><h3>{p.name}</h3><div className="parts thin2">{([p.done, p.now, p.plan]).map((n, i) => <i key={i} style={{ width: `${p.need ? (n / p.need) * 100 : 0}%` }} />)}</div><small>{gap > 0 ? `${courses(gap)} still to plan` : p.done >= p.need ? "Finished" : p.plan ? "All planned" : "Taking it now"}</small></span><b>{p.done} of {p.need}</b></div>; })}</List></Section>
    {checks.length > 0 && <Section title="Rules"><List>{checks.map((r) => <div className="row" key={r.title}><span className={`mark ${r.state}`} role="img" aria-label={{ ok: "Fine", warn: "Needs a look", todo: "Not yet" }[r.state]}>{r.state === "ok" ? <Icon n="check" /> : r.state === "warn" ? "!" : ""}</span><span className="g"><h3>{r.title}</h3><small className={r.state === "warn" ? "warn" : ""}>{r.sub}</small></span></div>)}</List><p className="m" style={{ marginTop: 8 }}>From BRACU’s programme page, December 2026. Check with your department before you register.</p></Section>}</div>
    <div className="col">{names(of("now")).map((s) => <Section key={s} title={rank(s) === rank(semestersFrom(today)[0]) ? `${s}, now` : s} right={<span className="m">{courses(sum(of("now").filter((i) => i.semester === s)))}</span>}>{rows(of("now").filter((i) => i.semester === s))}</Section>)}
      {names(of("plan")).map((s) => { const l = of("plan").filter((i) => i.semester === s); return <Section key={s} title={s} right={s === first ? <Link onClick={() => start(s)}>Start this semester</Link> : <span className="m">{courses(sum(l))}</span>}>{rows(l)}</Section>; })}
      {!of("now").length && !of("plan").length && <Empty>Add the courses you want to take, semester by semester. Nothing is final, so you can move them any time.</Empty>}
      <AddButton onClick={add}>Add courses to the plan</AddButton>
      {of("done").length > 0 ? <Section title="Finished">{names(of("done")).map((s) => { const l = of("done").filter((i) => i.semester === s), avg = cgpa(d.courses.filter((c) => l.some((i) => i.id === c.id))); return <div key={s} style={{ marginBottom: 14 }}><div className="h m" style={{ marginBottom: 6 }}><span>{s}</span><span>GPA {avg?.toFixed(2) ?? "–"}</span></div>{rows(l)}</div>; })}</Section>
        : null}
      <Link onClick={() => open(<CourseForm finished />)}>Add a course you have finished</Link></div></div></>;
}
