import { useRef, useState } from "react";
import { clock, DAYS, minutes, parse } from "./dates";
import { cgpa, marks, points, round1 } from "./logic";
import { GRADES, type Row } from "./model";
import { CourseForm, EventForm, MarkForm, SlotForm } from "./forms";
import { EventList } from "./Today";
import { readRoutine, type FoundClass } from "./routine";
import { uid } from "./store";
import { AddButton, Empty, Head, Hero, Icon, Link, List, MarkBar, Section, Tabs, go, useApp } from "./ui";
import { Missing } from "./Research";

export const useStudyTabs = () => { const { shown } = useApp(); return ([["week", "Week"], ["assignments", "Assignments"], ["exams", "Exams"], ["grades", "Grades"]] as [string, string][]).filter(([k]) => (k === "exams" ? shown("exams") || shown("duties") : shown(k))); };
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Pick your own classes from the ones found in the university's routine. */
function PickClasses({ list }: { list: FoundClass[] }) {
  const { d, act, close } = useApp(), [on, setOn] = useState<Set<number>>(new Set()), [find, setFind] = useState(""), [length, setLength] = useState("180"), [error, setError] = useState("");
  const all = list.map((c) => ({ ...c, title: `${c.code} ${c.name}`.trim(), end: c.end || hm(Math.min(1439, minutes(c.start) + Number(length))) }));
  const have = (c: (typeof all)[number]) => d.slots.some((s) => s.title === c.title && s.day === c.day && s.start === c.start);
  const clash = (c: (typeof all)[number], i: number) => [...d.slots.filter((s) => s.title !== c.title), ...all.filter((_, j) => j !== i && on.has(j))].find((s) => s.day === c.day && s.start < c.end && c.start < s.end)?.title;
  const words = find.toLowerCase().split(/\s+/).filter(Boolean), seen = all.map((c, i) => ({ c, i })).filter(({ c }) => words.every((w) => `${c.title} ${c.teacher} ${DAYS[c.day]}`.toLowerCase().includes(w)));
  const flip = (i: number) => { setError(""); setOn((o) => { const n = new Set(o); if (!n.delete(i)) n.add(i); return n; }); };
  const save = async () => {
    if (!on.size) return setError("Tick the classes you are taking.");
    if (await act(on.size === 1 ? "Class added" : `${on.size} classes added`, async (w) => { for (const i of on) { const c = all[i]; await w.put("slots", { id: uid(), kind: "class", title: c.title, day: c.day, start: c.start, end: c.end, place: c.room }); } })) close();
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>{/* Start on the heading, so a phone does not open its keyboard over the list. */}<h2 id="dt" tabIndex={-1} ref={(e) => { e?.setAttribute("autofocus", ""); }}>Which are yours?</h2>
    <label className="f" htmlFor="find">Find a course, teacher or day<input id="find" type="search" autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    <List>{seen.map(({ c, i }) => { const got = have(c), hit = on.has(i) && clash(c, i); return <button type="button" className="row" role="checkbox" aria-checked={got || on.has(i)} disabled={got} key={i} onClick={() => flip(i)}><span className="box"><Icon n="check" /></span><span className="g"><h3>{c.title}</h3><small>{DAYS[c.day]} {clock(c.start)}{[c.teacher, c.room].filter(Boolean).map((t) => `, ${t}`)}{got && ". Already in your week"}</small>{hit && <small className="warn">Same time as {hit}</small>}</span></button>; })}{!seen.length && <div className="row m">No match. Try the course code.</div>}</List>
    {list.some((c) => !c.end) && <label className="f" htmlFor="length">The PDF has no end times. Each class lasts<select id="length" value={length} onChange={(e) => setLength(e.target.value)}>{[["80", "1 hour 20 minutes"], ["90", "1 hour 30 minutes"], ["120", "2 hours"], ["170", "2 hours 50 minutes"], ["180", "3 hours"]].map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
    <p className="m">Check the times against the PDF. You can change each class later.</p>
    {error && <p className="err" role="alert">{error}</p>}
    <div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn">{on.size ? `Add ${on.size}` : "Add"}</button></div></form>;
}
function FromPdf() {
  const { open, toast } = useApp(), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  const read = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { open(<PickClasses list={await readRoutine(f)} />); } catch (e) { toast((e as Error).message); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  return <><p className="addlist"><button className="btn q wide" disabled={busy} onClick={() => file.current?.click()}><Icon n="save" />{busy ? "Reading the PDF" : "Add from a routine PDF"}</button></p><input ref={file} type="file" id="routine" accept="application/pdf,.pdf" hidden onChange={(e) => void read(e.target.files?.[0])} /></>;
}
export function Week() {
  const { d, today, open, act } = useApp(), tabs = useStudyTabs(), wd = parse(today).getDay(), on = (i: number) => d.slots.filter((c) => c.day === i).sort((a, b) => a.start.localeCompare(b.start));
  return <><Head title="Studies" /><Tabs items={tabs} current="week" /><div className="stack cards" style={{ gap: 18 }}>{DAYS.map((n, i) => on(i).length > 0 && <Section key={n} title={i === wd ? `${n}, today` : n}><List>{on(i).map((c) => <button className="row" key={c.id} onClick={() => open(<SlotForm x={c} />)}><span className="time">{clock(c.start)}</span><span className="g"><h3>{c.title}</h3><small>Until {clock(c.end)}{c.place && `. ${c.place}`}</small></span></button>)}</List></Section>)}</div>
    {!d.slots.length && <Empty>Your week is empty. Add your classes and consultation hours once, and they show on the right days.</Empty>}<AddButton onClick={() => open(<SlotForm />)}>Add class or consultation</AddButton><FromPdf />
    {d.slots.length > 0 && <Link onClick={() => act("Week cleared", async (w) => { for (const c of d.slots) await w.del("slots", c.id); })}>Clear the week for a new semester</Link>}</>;
}
export function Assignments() {
  const { open } = useApp();
  return <><Head title="Studies" /><Tabs items={useStudyTabs()} current="assignments" /><EventList kind="assignment" none="No assignments to do." /><AddButton onClick={() => open(<EventForm kind="assignment" />)}>Add assignment</AddButton></>;
}
export function Exams() {
  const { shown, open } = useApp();
  return <><Head title="Studies" /><Tabs items={useStudyTabs()} current="exams" /><div className="col split">
    {shown("exams") && <Section title="My exams" right={<Link onClick={() => open(<EventForm kind="exam" />)}>Add</Link>}><EventList kind="exam" none="No exams coming up." /></Section>}
    {shown("duties") && <Section title="Exam duties" right={<Link onClick={() => open(<EventForm kind="duty" />)}>Add</Link>}><EventList kind="duty" none="No duties coming up." /></Section>}</div></>;
}
export function Grades() {
  const { d, open, act } = useApp(), current = d.courses.filter((c) => !c.finished), past = d.courses.filter((c) => c.finished), all = cgpa(d.courses), so = cgpa(past), semesters = [...new Set(past.map((c) => c.semester))];
  return <><Head title="Studies" /><Tabs items={useStudyTabs()} current="grades" /><div className="col split"><div className="col">
    <Section title="Taking now" right={<Link onClick={() => open(<CourseForm />)}>Add course</Link>}>{current.length ? <div className="stack">{current.map((c) => { const m = marks(c); return <button className="card" key={c.id} onClick={() => go(`course-${c.id}`)}><div className="h"><h2>{c.code}</h2><Icon n="go" /></div>{c.name && <p className="m">{c.name}</p>}<MarkBar got={m.got} lost={m.lost} /><p style={{ fontWeight: 600 }}>{m.message}</p></button>; })}</div> : <Empty>Add this semester’s courses to track marks and see what you need for an A.</Empty>}</Section></div>
    <div className="col">{all !== null && <Section title={current.length ? "What if" : "CGPA"}><div className="card"><p className="m">{current.length ? "CGPA with these grades" : "From your finished courses"}</p><p className="big">{all.toFixed(2)}</p>{so !== null && current.length > 0 && <p className="m">{so.toFixed(2)} so far</p>}
      {current.map((c) => <label className="h" style={{ marginTop: 12 }} key={c.id} htmlFor={`g-${c.id}`}><span>{c.code}</span><select className="num" id={`g-${c.id}`} value={c.grade} onChange={(e) => act(`${c.code} set to ${e.target.value}`, (w) => w.patch("courses", c.id, { grade: e.target.value }))}>{GRADES.map((g) => <option key={g[0]}>{g[0]}</option>)}</select></label>)}</div></Section>}
      {semesters.map((s) => <Section title={s} key={s} right={<span className="m">GPA {cgpa(past.filter((c) => c.semester === s))?.toFixed(2)}</span>}><List>{past.filter((c) => c.semester === s).map((c) => <button className="row" key={c.id} onClick={() => open(<CourseForm x={c} />)}><span className="g"><h3>{c.code}</h3>{c.name && <small>{c.name}</small>}</span><b>{c.grade}</b><span className="rel">{points(c.grade).toFixed(1)}</span></button>)}</List></Section>)}</div></div></>;
}
export function Course({ id }: { id: string }) {
  const { d, open } = useApp(), c = d.courses.find((x) => x.id === id);
  if (!c) return <Missing back="grades" />;
  const m = marks(c), part = (x: Row<"courses">["items"][number], i: number) => <button className="row" key={i} onClick={() => open(<MarkForm c={c} i={i} />)}><span className="g"><h3>{x.name}</h3><small>Out of {x.outOf}</small></span><b className={x.got === null ? "m" : ""}>{x.got === null ? "Add mark" : round1(x.got)}</b></button>;
  return <><Head title={c.code} sub={c.name} back="grades" right={<Link onClick={() => open(<CourseForm x={c} />)}>Edit</Link>} /><div className="col split"><Hero><p>Goal: 90 marks for an A</p><h2>{m.message}</h2><MarkBar got={m.got} lost={m.lost} /><p>{m.done ? `Earned ${round1(m.got)}, lost ${round1(m.lost)}.${m.canLose >= 0 ? ` You can lose ${round1(m.canLose)} more.` : ""}` : "You can lose 10 marks in total."}</p></Hero>
    <Section title="Marks" right={<Link onClick={() => open(<MarkForm c={c} />)}>Add</Link>}>{c.items.length ? <List>{c.items.map(part)}</List> : <Empty>Add the parts of this course, such as quizzes, midterm and final. Together they make 100.</Empty>}{c.items.length > 0 && m.planned < 100 && <p className="m" style={{ marginTop: 8 }}>{round1(100 - m.planned)} marks are not listed yet.</p>}</Section></div></>;
}
