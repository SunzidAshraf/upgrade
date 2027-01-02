import { useEffect, useMemo, useRef, useState } from "react";
import { clock, DAYS, minutes } from "./dates";
import { bill, cgpa } from "./logic";
import { GRADES, type Row } from "./model";
import { Form, unplan } from "./forms";
import { clashes, combos, hm, overlaps, type Combo } from "./plan";
import { readRoutine, type FoundClass } from "./routine";
import { uid } from "./store";
import { Empty, Head, Icon, Link, List, Section, Title, go, taka, useApp } from "./ui";

type Option = Row<"options">;
const nameOf = (o: { code: string; name: string }) => `${o.code} ${o.name}`.trim();
const when = (meets: { day: number; start: string }[]) => meets.map((m) => `${DAYS[m.day]} ${clock(m.start)}`).join(", ");

/** Pick classes from the ones found in the university's routine, for this week or for the planner. */
function PickClasses({ list, to }: { list: FoundClass[]; to: "week" | "plan" }) {
  const { d, act, close } = useApp(), [on, setOn] = useState<Set<number>>(new Set()), [find, setFind] = useState(""), [length, setLength] = useState("180"), [error, setError] = useState(""), saving = useRef(false);
  const all = list.map((c) => ({ ...c, title: nameOf(c), meets: c.meets.map((m) => ({ ...m, end: m.end || hm(Math.min(1439, minutes(m.start) + Number(length))) })) })), week = d.slots.map((s) => ({ title: s.title, meets: [s] }));
  const have = (c: (typeof all)[number]) => (to === "week" ? c.meets.every((m) => d.slots.some((s) => s.title === c.title && s.day === m.day && s.start === m.start)) : d.options.some((o) => o.code === c.code && o.teacher === c.teacher && when(o.meets) === when(c.meets)));
  const clash = (c: (typeof all)[number], i: number) => (to === "plan" ? undefined : [...week.filter((s) => s.title !== c.title), ...all.filter((_, j) => j !== i && on.has(j))].find((s) => clashes(s, c))?.title);
  const words = find.toLowerCase().split(/\s+/).filter(Boolean), seen = all.map((c, i) => ({ c, i })).filter(({ c }) => words.every((w) => `${c.title} ${c.teacher} ${when(c.meets)}`.toLowerCase().includes(w)));
  const flip = (i: number) => { setError(""); setOn((o) => { const n = new Set(o); if (!n.delete(i)) n.add(i); return n; }); };
  const save = async () => {
    if (!on.size) return setError(to === "week" ? "Tick the classes you are taking." : "Tick the classes you might take.");
    if (saving.current) return; // a second tap must not add everything twice
    saving.current = true;
    if (await act(on.size === 1 ? "Class added" : `${on.size} classes added`, async (w) => {
      await Promise.all([...on].map((i) => all[i]).flatMap((c) => (to === "plan"
        ? [w.put("options", { id: uid(), code: c.code, name: c.name, teacher: c.teacher, credits: 3, must: false, meets: c.meets })]
        : c.meets.map((m) => w.put("slots", { id: uid(), kind: "class", title: c.title, day: m.day, start: m.start, end: m.end, place: m.room })))));
    })) close();
    saving.current = false;
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(); }}><Title>{to === "week" ? "Which are yours?" : "Which might you take?"}</Title>
    <label className="f" htmlFor="find">Find a course, teacher or day<input id="find" type="search" autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    <List>{seen.map(({ c, i }) => { const got = have(c), hit = on.has(i) && clash(c, i), rooms = [...new Set(c.meets.map((m) => m.room))]; return <button type="button" className="row" role="checkbox" aria-checked={got || on.has(i)} disabled={got} key={i} onClick={() => flip(i)}><span className="box"><Icon n="check" /></span><span className="g"><h3>{c.title}</h3><small>{[when(c.meets), c.teacher, ...rooms].filter(Boolean).join(", ")}{got && (to === "week" ? ". Already in your week" : ". Already in your list")}</small>{hit && <small className="warn">Same time as {hit}</small>}</span></button>; })}{!seen.length && <div className="row m">No match. Try the course code.</div>}</List>
    {list.some((c) => c.meets.some((m) => !m.end)) && <label className="f" htmlFor="length">The PDF has no end times. Each class lasts<select id="length" value={length} onChange={(e) => setLength(e.target.value)}>{[["80", "1 hour 20 minutes"], ["90", "1 hour 30 minutes"], ["120", "2 hours"], ["170", "2 hours 50 minutes"], ["180", "3 hours"]].map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
    <p className="m">Check the times against the PDF. You can change each class later.</p>
    {error && <p className="err" role="alert">{error}</p>}
    <div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn">{on.size ? `Add ${on.size}` : "Add"}</button></div></form>;
}
export function FromPdf({ to }: { to: "week" | "plan" }) {
  const { open, toast } = useApp(), file = useRef<HTMLInputElement>(null), here = useRef(true), [busy, setBusy] = useState(false);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const read = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    // Leaving the page while the PDF is read means you no longer want it.
    try { const list = await readRoutine(f); if (here.current) open(<PickClasses list={list} to={to} />); } catch (e) { if (here.current) toast((e as Error).message); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  return <><p className="addlist"><button className="btn q wide" disabled={busy} onClick={() => file.current?.click()}><Icon n="save" />{busy ? "Reading the PDF" : "Add from a routine PDF"}</button></p><input ref={file} type="file" id="routine" accept="application/pdf,.pdf" hidden onChange={(e) => void read(e.target.files?.[0])} /></>;
}

const DAYNAMES = DAYS.map((n, i) => [String(i), n] as [string, string]);
const OptionForm = ({ x }: { x?: Option }) => {
  const a = x?.meets[0], b = x?.meets[1], two = (v: Record<string, string>) => v.twice === "yes";
  return <Form title={x ? "Edit course" : "New course to consider"} fields={[
    { k: "code", label: "Code", required: true, half: true, value: x?.code }, { k: "credits", label: "Credits", type: "number", min: 0, max: 30, required: true, half: true, value: x?.credits ?? 3 },
    { k: "name", label: "Course name", value: x?.name }, { k: "teacher", label: "Teacher or section", value: x?.teacher },
    {k:"prerequisites",label:"Prerequisites (comma-separated codes)",value:x?.prerequisites},
    { k: "must", label: "How sure are you?", type: "select", value: x?.must ? "yes" : "no", options: [["no", "Maybe"], ["yes", "Must take this one"]] },
    { k: "day", label: "Day", type: "select", value: a?.day ?? 0, options: DAYNAMES }, { k: "start", label: "Starts", type: "time", required: true, half: true, value: a?.start ?? "18:30" }, { k: "end", label: "Ends", type: "time", required: true, half: true, value: a?.end ?? "21:30" },
    { k: "twice", label: "Second class in the week", type: "select", value: b ? "yes" : "no", options: [["no", "No"], ["yes", "Yes"]] },
    { k: "day2", label: "Second day", type: "select", value: b?.day ?? 2, options: DAYNAMES, when: two }, { k: "start2", label: "Second start", type: "time", required: true, half: true, value: b?.start ?? "18:30", when: two }, { k: "end2", label: "Second end", type: "time", required: true, half: true, value: b?.end ?? "21:30", when: two },
  ]} check={(v) => (Number(v.credits) < 0 || Number(v.credits) > 30 ? "Credits should be between 0 and 30." : v.end <= v.start || (two(v) && v.end2 <= v.start2) ? "The end time should be after the start time." : undefined)}
    save={(w, v) => w.put("options", {
      id: x?.id ?? uid(), code: v.code.toUpperCase(), name: v.name, teacher: v.teacher, prerequisites:v.prerequisites, credits: Number(v.credits) || 0, must: v.must === "yes",
      meets: [{ day: Number(v.day), start: v.start, end: v.end, room: a?.room ?? "" }, ...(two(v) ? [{ day: Number(v.day2), start: v.start2, end: v.end2, room: b?.room ?? "" }, ...(x?.meets.slice(2) ?? [])] : [])],
    })} remove={x && { label: "Remove from the list", run: (w) => w.del("options", x.id) }} />;
};
/** Moves a plan into the real week, courses and tuition. */
const StartForm = ({ c, grade }: { c: Combo; grade: string }) => {
  const { d, shown } = useApp(), last = d.bills.slice().sort((a, b) => b.order - a.order)[0], old = d.slots.filter((s) => s.kind === "class" && !s.termId);
  return <Form title="Use this plan" done="Semester set up" then="week" fields={[
    { k: "name", label: "Semester name", required: true }, ...(old.length ? [{ k: "old", label: `The ${old.length} class${old.length === 1 ? "" : "es"} in your week now`, type: "select" as const, options: [["remove", "Remove"], ["keep", "Keep"]] as [string, string][] }] : []),
    ...(last && shown("tuition") ? [{ k: "bill", label: "Semester bill", type: "select" as const, options: [["yes", "Add one with the same fees"], ["no", "I’ll do it later"]] as [string, string][] }] : []),
  ]} note={`Adds ${c.picks.map((p) => p.code).join(", ")} to your week and to Grades. Consultation hours stay. Undo takes it all back.`}
    save={async (w, v) => {
      if (v.old === "remove") for (const s of old) await w.del("slots", s.id);
      const termId=(await w.all("journal")).find(j=>j.kind==="term" && j.fields.title===v.name && j.fields.status!=="Archived")?.id;
      for (const p of c.picks) {
        const existing=(await w.all("courses")).find(x=>x.code===p.code && x.semester===v.name);
        const courseId=existing?.id??uid();
        for (const m of p.meets) await w.put("slots", { id: uid(),courseId,termId, kind: "class", title: nameOf(p), day: m.day, start: m.start, end: m.end, place: m.room });
        if (!existing) await w.put("courses", { id: courseId, code: p.code, name: p.name, credits: p.credits, grade, finished: false, semester: v.name, items: [] });
      }
      await unplan(w, c.picks.map((p) => p.code));
      if (v.bill === "yes" && last) await w.put("bills", { ...last, id: uid(), name: v.name, credits: c.credits, other: 0, order: last.order + 1 });
    }} />;
};
export function Planner() {
  const { d, open, shown } = useApp(), options = d.options.slice().sort((a, b) => a.code.localeCompare(b.code) || a.meets[0].day - b.meets[0].day), codes = new Set(options.map((o) => o.code)).size;
  const [want, setWant] = useState(3), [grade, setGrade] = useState("A-"), [all, setAll] = useState(false), count = Math.min(want, Math.max(1, codes));
  const l = useMemo(() => combos(d.options, count), [d.options, count]), last = d.bills.slice().sort((a, b) => b.order - a.order)[0], consult = d.slots.filter((s) => s.kind === "consultation");
  const cost = (credits: number) => (last && shown("tuition") ? bill({ ...last, id: "", credits, other: 0 }, []).total : null);
  const after = (c: Combo) => cgpa([...d.courses, ...c.picks.map((p) => ({ id: p.id, code: p.code, name: "", credits: p.credits, grade, finished: false, semester: "", items: [] }))]);
  const even = l.every((c) => c.credits === l[0].credits), money = l[0] && cost(l[0].credits), musts = new Set(options.filter((o) => o.must).map((o) => o.code)).size;
  const normalize=(code:string)=>code.toUpperCase().replace(/[^A-Z0-9]/g,"");
  const passed=new Set(d.courses.filter(x=>x.finished&&x.grade!=="F").map(x=>normalize(x.code)));
  const missing=(o:Row<"options">)=>{
    const codes=(o.prerequisites||"").split(",").map(normalize).filter(Boolean);
    if(["CSE700","CSE700B"].includes(normalize(o.code)))codes.push("CSE791");
    return [...new Set(codes.filter(x=>!passed.has(x)))];
  };
  const facts = (c: Combo) => [c.picks.some(o=>missing(o).length) && "Check prerequisites",`${c.credits} credits`, cost(c.credits) !== null && taka(cost(c.credits)!), after(c) !== null && `CGPA ${after(c)!.toFixed(2)}`].filter(Boolean).join(", ");
  return <><Head title="Plan a semester" back="more" /><div className="col split"><div className="col">
    <Section title="Courses you might take" right={<Link onClick={() => open(<OptionForm />)}>Add</Link>}>{options.length ? <List>{options.map((o) => <button className="row" key={o.id} onClick={() => open(<OptionForm x={o} />)}><span className="g"><h3>{nameOf(o)}</h3><small>{[when(o.meets), o.teacher,missing(o).length?"Check "+missing(o).join(", "):""].filter(Boolean).join(", ")}</small></span>{o.must && <span className="chip">Must take</span>}</button>)}</List> : <Empty>Add more courses than you need. UpGrade finds the ones that fit together, and shows the cost and your CGPA.</Empty>}<FromPdf to="plan" /></Section></div>
    {options.length > 0 && <div className="col"><Section title="Your plan"><div className="card stack"><div className="two"><label className="f" htmlFor="want">Courses to take<select id="want" value={count} onChange={(e) => { setAll(false); setWant(+e.target.value); }}>{Array.from({ length: Math.min(6, codes) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label><label className="f" htmlFor="grade">Grade you expect<select id="grade" value={grade} onChange={(e) => setGrade(e.target.value)}>{GRADES.map((g) => <option key={g[0]}>{g[0]}</option>)}</select></label></div>
      {l.length > 0 && even && <div>{money !== null && <><p className="big" style={{ marginTop: 6 }}>{taka(money!)}</p><p className="m">for {l[0].credits} credits{last.waiver > 0 && `, with your ${last.waiver}% waiver`}</p></>}<p style={{ marginTop: 6 }}>CGPA with these grades: <b>{after(l[0])?.toFixed(2) ?? "–"}</b></p></div>}
      {!last && shown("tuition") && <p className="m">Add your fees in <Link onClick={() => go("tuition")}>Tuition</Link> to see the cost.</p>}</div></Section>
      <Section title={l.length ? `${l.length >= 3000 ? "Over 3,000" : l.length} way${l.length === 1 ? " that fits" : "s that fit"}` : "Nothing fits yet"}>{l.length ? <div className="stack">{l.slice(0, all ? 60 : 3).map((c) => { const busy = consult.find((s) => c.picks.some((p) => p.meets.some((m) => overlaps(m, s)))); return <div className="card stack" key={c.picks.map((p) => p.id).join()}><div className="h"><h3>{c.days.map((x) => DAYS[x]).join(", ")}</h3><span className="chip">{c.days.length} day{c.days.length === 1 ? "" : "s"}</span></div>
        {c.picks.slice().sort((a, b) => a.meets[0].day - b.meets[0].day || a.meets[0].start.localeCompare(b.meets[0].start)).map((p) => <div key={p.id}><p style={{ fontWeight: 600 }}>{nameOf(p)}</p><p className="m">{[when(p.meets), p.teacher].filter(Boolean).join(", ")}</p></div>)}{!even && <p className="m">{facts(c)}</p>}{busy && <p className="warn m">Same time as {busy.title}</p>}<button className="btn q" onClick={() => open(<StartForm c={c} grade={grade} />)}>Use this plan</button></div>; })}
        {l.length > 3 && !all && <Link onClick={() => setAll(true)}>Show {l.length > 60 ? "60" : `all ${l.length}`}</Link>}</div> : <Empty>{musts > count ? `You marked ${musts} courses as must take. Take more courses, or change one to maybe.` : "These courses are at the same time as each other. Add another section or course, or take fewer."}</Empty>}</Section></div>}</div></>;
}
