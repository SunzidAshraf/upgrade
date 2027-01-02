import { inSession } from "./academic";
import { addDays, clock, DAYS, parse } from "./dates";
import { cgpa, marks, points, round1 } from "./logic";
import { tally } from "./credits";
import { GRADES, type Row } from "./model";
import { CourseForm, EventForm, MarkForm, SlotForm } from "./forms";
import { EventList } from "./Today";
import { FromPdf } from "./Planner";
import { forecast } from "./plan";
import { AddButton, Empty, Head, Hero, Icon, Link, List, MarkBar, Section, Tabs, go, useApp } from "./ui";
import { Missing } from "./Research";

export const useStudyTabs = () => { const { shown } = useApp(); return ([["week", "Week"], ["assignments", "Assignments"], ["exams", "Exams"], ["grades", "Grades"]] as [string, string][]).filter(([k]) => (k === "exams" ? shown("exams") || shown("duties") : shown(k))); };
export function Week() {
  const { d, today, open, act } = useApp(), tabs = useStudyTabs(), wd = parse(today).getDay(), on = (i: number) => d.slots.filter((c) => c.day === i && inSession(d,c,addDays(today,i-wd))).sort((a, b) => a.start.localeCompare(b.start));
  return <><Head title="Studies" /><Tabs items={tabs} current="week" /><div className="stack cards" style={{ gap: 18 }}>{DAYS.map((n, i) => on(i).length > 0 && <Section key={n} title={i === wd ? `${n}, today` : n}><List>{on(i).map((c) => <button className="row" key={c.id} onClick={() => open(<SlotForm x={c} />)}><span className="time">{clock(c.start)}</span><span className="g"><h3>{c.title}</h3><small>Until {clock(c.end)}{c.place && `. ${c.place}`}</small></span></button>)}</List></Section>)}</div>
    {!d.slots.length && <Empty>Your week is empty. Add your classes and consultation hours once, and they show on the right days.</Empty>}<AddButton onClick={() => open(<SlotForm />)}>Add class or consultation</AddButton><FromPdf to="week" />
    {d.slots.some(s=>s.termId||s.once||s.skip) && <details className="card"><summary>Semester schedules</summary>{d.slots.filter(s=>s.termId||s.once||s.skip).map(s=><p key={s.id}><Link onClick={()=>open(<SlotForm x={s}/>)}>{s.title} · {s.once||DAYS[s.day]} · {d.journal.find(j=>j.id===s.termId)?.fields.title}</Link></p>)}</details>}
    {d.slots.some(s=>!s.termId) && <Link onClick={() => act("Week cleared", async (w) => { for (const c of await w.all("slots")) if(!c.termId)await w.del("slots", c.id); })}>Clear the week for a new semester</Link>}</>;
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
  const { d, open, act, shown } = useApp(), t = shown("degree") && d.degree[0] ? tally(d, d.degree[0]) : null, current = d.courses.filter((c) => !c.finished), past = d.courses.filter((c) => c.finished), all = cgpa(d.courses), so = cgpa(past), semesters = [...new Set(past.map((c) => c.semester))];
  return <><Head title="Studies" /><Tabs items={useStudyTabs()} current="grades" /><div className="col split"><div className="col">
    <Section title="Taking now" right={<Link onClick={() => open(<CourseForm />)}>Add course</Link>}>{current.length ? <div className="stack">{current.map((c) => { const m = marks(c); return <button className="card" key={c.id} onClick={() => go(`course-${c.id}`)}><div className="h"><h2>{c.code}</h2><Icon n="go" /></div>{c.name && <p className="m">{c.name}</p>}<MarkBar got={m.got} lost={m.lost} /><p style={{ fontWeight: 600 }}>{m.message}</p></button>; })}</div> : <Empty>Add this semester’s courses to track marks and see what you need for an A.</Empty>}</Section></div>
    <div className="col">{all !== null && <Section title={current.length ? "What if" : "CGPA"}><div className="card"><p className="m">{current.length ? "CGPA with these grades" : "From your finished courses"}</p><p className="big">{all.toFixed(2)}</p>{so !== null && current.length > 0 && <p className="m">{so.toFixed(2)} so far</p>}
      {current.map((c) => <label className="h" style={{ marginTop: 12 }} key={c.id} htmlFor={`g-${c.id}`}><span>{c.code}</span><select className="num" id={`g-${c.id}`} value={c.grade} onChange={(e) => act(`${c.code} set to ${e.target.value}`, (w) => w.patch("courses", c.id, { grade: e.target.value }))}>{GRADES.map((g) => <option key={g[0]}>{g[0]}</option>)}</select></label>)}</div></Section>}
      {t && <List><button className="row" onClick={() => go("degree")}><span className="g"><h3>Degree plan</h3><small>{t.done} of {t.total} credits finished</small></span><Icon n="go" /></button></List>}
      {semesters.map((s) => <Section title={s} key={s} right={<span className="m">GPA {cgpa(past.filter((c) => c.semester === s))?.toFixed(2)}</span>}><List>{past.filter((c) => c.semester === s).map((c) => <button className="row" key={c.id} onClick={() => open(<CourseForm x={c} />)}><span className="g"><h3>{c.code}</h3>{c.name && <small>{c.name}</small>}</span><b>{c.grade}</b><span className="rel">{points(c.grade).toFixed(1)}</span></button>)}</List></Section>)}</div></div></>;
}
import { CourseHub } from "./Workspace";
export function Course({ id }: { id: string }) {
  const { d, open } = useApp(), c = d.courses.find((x) => x.id === id);
  if (!c) return <Missing back="grades" />;
  const m = marks(c), f = forecast(c), part = (x: Row<"courses">["items"][number], i: number) => <button className="row" key={i} onClick={() => open(<MarkForm c={c} i={i} />)}><span className="g"><h3>{x.name}</h3><small>Out of {x.outOf}{x.raw && " · "+x.raw+" out of "+x.maxRaw}{x.minimum && x.got!==null && x.got*100 < x.outOf*x.minimum ? " · Below minimum":""}</small></span><b className={x.got === null ? "m" : ""}>{x.got === null ? "Add mark" : round1(x.got)}</b></button>;
  return <><Head title={c.code} sub={c.name} back="grades" right={<Link onClick={() => open(<CourseForm x={c} />)}>Edit</Link>} /><div className="col split"><div className="col"><Hero><p>Goal: 90 marks for an A</p><h2>{m.message}</h2><MarkBar got={m.got} lost={m.lost} /><p>{m.done ? `Earned ${round1(m.got)}, lost ${round1(m.lost)}.${m.canLose >= 0 ? ` You can lose ${round1(m.canLose)} more.` : ""}` : "You can lose 10 marks in total."}</p></Hero>
      {m.done > 0 && m.done < 100 && <Section title="Forecast"><div className="card">{f.ready ? <><p className="m">Likely final mark</p><p className="big">{f.low === f.high ? f.low : `${f.low} to ${f.high}`}</p><div className="span" role="img" aria-label={`Between ${f.low} and ${f.high} out of 100`}><i style={{ left: `${f.low}%`, width: `${Math.max(1, f.high - f.low)}%` }} /></div><p style={{ fontWeight: 600 }}>{f.from === f.to ? f.from : `${f.from} to ${f.to}`}</p><p className="m">If the rest goes like your {f.n} marks so far, this is right about 8 times out of 10.</p></> : <p className="m">Add {f.more} more mark{f.more === 1 ? "" : "s"} to see where your final mark may land.</p>}</div></Section>}</div>
    <div className="col"><CourseHub course={c} /><Section title="Marks" right={<Link onClick={() => open(<MarkForm c={c} />)}>Add</Link>}>{c.items.length ? <List>{c.items.map(part)}</List> : <Empty>Add the parts of this course, such as quizzes, midterm and final. Together they make 100.</Empty>}{c.items.length > 0 && m.planned < 100 && <p className="m" style={{ marginTop: 8 }}>{round1(100 - m.planned)} marks are not listed yet.</p>}</Section></div></div></>;
}
