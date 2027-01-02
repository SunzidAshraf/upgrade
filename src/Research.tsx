import { useState } from "react";
import { clock, dayInline, dayLabel } from "./dates";
import { idleDays, NUDGE, nextMeeting, progress, summary } from "./logic";
import { STAGES, type Row } from "./model";
import { CompareRuns, GroupReport, RunTable } from "./Reports";
import { ReadingLink } from "./Reading";
import { uid } from "./store";
import { ChapterForm, ExperimentForm, FinishForm, finished, GroupForm, GroupTaskForm, LinkForm, LogForm, MeetingForm, MemberForm, PaperForm, StepForm, TaskForm } from "./forms";
import { AddButton, Avatar, Bar, Empty, Head, Hero, Icon, Link, List, Rel, Section, Tabs, TickRow, Tile, go, useApp } from "./ui";

export const useResearchTabs = () => { const { shown } = useApp(); return ([["papers", "Papers"], ["groups", "Groups"], ["thesis", "Thesis"], ["reading", "Reading"]] as [string, string][]).filter((t) => shown(t[0])); };
const Notes = ({ owner }: { owner: string }) => {
  const { d, open } = useApp(), [all, setAll] = useState(false), l = d.logs.filter((x) => x.owner === owner).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  if (!l.length) return <Empty>Nothing written yet.</Empty>;
  return <><List>{(all ? l : l.slice(0, 5)).map((x) => <button className="row ends" key={x.id} onClick={() => open(<LogForm owner={owner} x={x} />)}><Tile date={x.date} /><p className="g pre">{x.text}</p></button>)}</List>{l.length > 5 && !all && <Link onClick={() => setAll(true)}>Show all {l.length}</Link>}</>;
};
const Meetings = ({ owner, title }: { owner: string; title: string }) => {
  const { d, open, today } = useApp(), m = nextMeeting(d.events, owner);
  return <Section title={title} right={<span className="links">{!m && <Link onClick={() => open(<MeetingForm owner={owner} />)}>Plan</Link>}<Link onClick={() => open(<LogForm owner={owner} />)}>Add note</Link></span>}>
    {m && <div className="card stack" style={{ marginBottom: 10 }}><button className="t" onClick={() => open(<MeetingForm x={m} owner={owner} />)}><h3>{m.date < today ? "Not finished yet: " : "Next: "}{dayInline(m.date, today)}, {clock(m.time)}</h3>{m.place && <small>{m.place}</small>}</button><button className="btn" onClick={() => open(<FinishForm owner={owner} />)}>Finish meeting</button></div>}
    <Notes owner={owner} /></Section>;
};
export function Papers() {
  const { d, today, open } = useApp(), tabs = useResearchTabs(), rank = (p: Row<"papers">) => (p.stage > 7 ? 1 : 0), l = d.papers.slice().sort((a, b) => rank(a) - rank(b) || (a.due || "9").localeCompare(b.due || "9"));
  return <><Head title="Research" /><Tabs items={tabs} current="papers" /><div className="stack cards">{l.map((p) => {
    const idle = idleDays(p.touched, today);
    return <button className="card" key={p.id} onClick={() => go(`paper-${p.id}`)}><h2>{p.title}</h2><p style={{ marginTop: 6 }}><span className="chip">{STAGES[p.stage]}</span>{p.due && p.stage < 5 && <small> Due {dayInline(p.due, today)}</small>}</p>
      {p.stage < 8 && idle >= NUDGE ? <p style={{ marginTop: 8 }}><span className="chip w">No activity for {idle} days</span></p> : p.stage < 8 && <div className="pair"><span>Code</span><Bar v={p.code} /><b>{p.code}%</b><span>Writing</span><Bar v={p.writing} /><b>{p.writing}%</b></div>}</button>;
  })}</div>{!l.length && <Empty>No papers or projects yet. Add your first one to track its stage, code and writing.</Empty>}<AddButton onClick={() => open(<PaperForm />)}>Add paper or project</AddButton></>;
}
const Slide = ({ p, k, label }: { p: Row<"papers">; k: "code" | "writing"; label: string }) => {
  const { act, today } = useApp(), [v, setV] = useState<number | null>(null), shown = v ?? p[k];
  const save = async () => { if (v !== null && v !== p[k]) await act(`${label} at ${v}%`, (w) => w.patch("papers", p.id, { [k]: v, touched: today })); setV(null); };
  return <><label className="h" htmlFor={`r-${k}`}><span>{label}</span><b>{shown}%</b></label><input type="range" id={`r-${k}`} min="0" max="100" step="5" value={shown} style={{ ["--v" as string]: `${shown}%` }} onChange={(e) => setV(+e.target.value)} onPointerUp={save} onKeyUp={save} onBlur={save} /></>;
};
export function Paper({ id }: { id: string }) {
  const { d, today, open, act, close } = useApp(), p = d.papers.find((x) => x.id === id);
  if (!p) return <Missing back="papers" />;
  const tasks = d.tasks.filter((t) => t.paperId === id).sort((a, b) => +a.done - +b.done || a.date.localeCompare(b.date));
  const move = (i: number) => { close(); if (i === p.stage) return; return act(`Moved to ${STAGES[i].toLowerCase()}`, async (w) => { await w.patch("papers", id, { stage: i, touched: today }); await w.put("history", { id: uid(), date: today, kind: "stage", owner: id, who: "", title: p.title, from: p.stage, to: i }); }); };
  const next = p.stage < 6 ? [p.stage + 1] : p.stage === 6 ? [7, 8, 9] : p.stage === 7 ? [6, 8, 9] : [];
  const pick = () => open(<><div className="h" style={{ marginBottom: 14 }}><h2 id="dt">Change stage</h2><Link onClick={close}>Close</Link></div><List>{STAGES.map((s, i) => <button className="row" key={s} aria-current={i === p.stage || undefined} onClick={() => move(i)}><span className="g">{s}</span>{i === p.stage && <Icon n="check" />}</button>)}</List></>);
  return <><Head title={p.title} sub={p.due ? `Due ${dayInline(p.due, today)}` : "No deadline"} back="papers" right={<Link onClick={() => open(<PaperForm x={p} />)}>Edit</Link>} /><div className="col split"><div className="col">
    <Section title="Stage" right={<Link onClick={pick}>Change</Link>}><div className="card"><div className="h"><p className="big" style={{ fontSize: 24 }}>{STAGES[p.stage]}</p>{p.stage < 8 && <span className="m">Step {p.stage + 1} of 8</span>}</div>
      <div className="steps">{STAGES.slice(0, 8).map((s, i) => <i key={s} className={i <= p.stage ? "on" : ""} />)}</div>
      {next.length ? <div className="acts">{next.map((i, k) => <button key={i} className={`btn ${k ? "q" : ""}`} onClick={() => move(i)}>{next.length > 1 ? STAGES[i] : `Move to ${STAGES[i].toLowerCase()}`}</button>)}</div> : <p className="m">This paper is finished.</p>}</div></Section>
    <Section title="Progress"><div className="card"><Slide p={p} k="code" label="Code" /><Slide p={p} k="writing" label="Writing" /></div></Section></div>
    <div className="col"><Section title="Tasks" right={<Link onClick={() => open(<TaskForm paperId={id} />)}>Add</Link>}>{tasks.length ? <List>{tasks.map((t) => <TickRow key={t.id} title={t.title} sub={t.done ? undefined : dayLabel(t.date, today)} on={t.done} onOpen={() => open(<TaskForm x={t} />)} onTick={() => act(t.done ? "Task reopened" : "Task done", async (w) => { await w.patch("tasks", t.id, { done: !t.done }); await w.patch("papers", id, { touched: today }); })} />)}</List> : <Empty>No tasks yet.</Empty>}</Section>
      <Meetings owner={id} title="Supervisor meetings" /><ReadingLink of={id} /></div></div></>;
}
export function Groups() {
  const { d, today, open } = useApp(), tabs = useResearchTabs();
  return <><Head title="Research" /><Tabs items={tabs} current="groups" /><div className="stack cards">{d.groups.map((g) => {
    const m = nextMeeting(d.events, g.id), n = d.groupTasks.filter((t) => t.groupId === g.id && !t.done).length, idle = idleDays(g.touched, today), late = m && m.date < today;
    return <button className="card" key={g.id} onClick={() => go(`group-${g.id}`)}><div className="h"><h2>{g.name}</h2><span className="avs">{g.members.slice(0, 5).map((x, i) => <Avatar key={i} name={x.name} />)}</span></div>{g.topic && <p className="m">{g.topic}</p>}
      <p style={{ marginTop: 10 }}><span className={`chip ${m && !late ? "" : "w"}`}>{!m ? "No meeting set" : late ? `Finish the meeting from ${dayInline(m.date, today)}` : `Meeting ${dayInline(m.date, today)}, ${clock(m.time)}`}</span></p>
      {idle >= NUDGE && <p style={{ marginTop: 8 }}><span className="chip w">No activity for {idle} days</span></p>}
      <p className="m" style={{ marginTop: 8 }}>{n ? `${n} open task${n > 1 ? "s" : ""}` : "No open tasks"}{g.defense && `. Defense ${dayInline(g.defense, today)}`}</p></button>;
  })}</div>{!d.groups.length && <Empty>No groups yet. Add one to keep its meetings, tasks and members together.</Empty>}<AddButton onClick={() => open(<GroupForm />)}>Add group</AddButton></>;
}
export function Group({ id }: { id: string }) {
  const { d, today, open, act } = useApp(), g = d.groups.find((x) => x.id === id);
  if (!g) return <Missing back="groups" />;
  const m = nextMeeting(d.events, id), tasks = d.groupTasks.filter((t) => t.groupId === id).sort((a, b) => +a.done - +b.done);
  return <><Head title={g.name} sub={g.topic} back="groups" right={<Link onClick={() => open(<GroupForm x={g} />)}>Edit</Link>} /><div className="col split"><div className="col">
    {m ? <Hero><p>{m.date < today ? "This meeting has passed" : "Next meeting"}</p><h2>{dayLabel(m.date, today)}, {clock(m.time)}</h2>{m.place && <p>{m.place}</p>}<p className="pre">{g.plan || "No plan written yet."}</p><div className="acts"><button className="btn" onClick={() => open(<FinishForm owner={id} />)}>Finish meeting</button><button className="btn" onClick={() => open(<MeetingForm x={m} owner={id} />)}>Change</button></div></Hero>
      : <section className="card stack"><h2>No meeting set</h2>{g.plan && <p className="pre m">{g.plan}</p>}<button className="btn" onClick={() => open(<MeetingForm owner={id} />)}>Set next meeting</button></section>}
    <Section title="Tasks" right={<Link onClick={() => open(<GroupTaskForm g={g} />)}>Add</Link>}>{tasks.length ? <List>{tasks.map((t) => <TickRow key={t.id} title={t.title} sub={`${t.who}${t.carried && !t.done ? ". Carried over from last meeting" : ""}`} on={t.done} onOpen={() => open(<GroupTaskForm g={g} x={t} />)} onTick={() => act(t.done ? "Task reopened" : "Task done", async (w) => { await w.patch("groupTasks", t.id, { done: !t.done }); if (t.done) await w.del("history", `t-${t.id}`); else await w.put("history", finished(t, today)); await w.patch("groups", id, { touched: today }); })} />)}</List> : <Empty>No tasks yet.</Empty>}</Section></div>
    <div className="col"><Section title="Past meetings" right={<Link onClick={() => open(<LogForm owner={id} />)}>Add note</Link>}><Notes owner={id} /></Section>
      <Section title="Members" right={<Link onClick={() => open(<MemberForm g={g} />)}>Add</Link>}>{g.members.length ? <List>{g.members.map((x, i) => <button className="row" key={i} onClick={() => open(<MemberForm g={g} i={i} />)}><Avatar name={x.name} /><span className="g"><h3>{x.name}</h3>{x.email && <small>{x.email}</small>}</span></button>)}</List> : <Empty>No members yet.</Empty>}</Section>
      {g.defense && <Section title="Defense"><List><div className="row"><Tile date={g.defense} /><h3 className="g">{dayLabel(g.defense, today)}</h3><Rel date={g.defense} /></div></List></Section>}
      <div className="stack"><button className="btn q wide" onClick={() => open(<Summary g={g} />)}>Make a summary to send</button><button className="btn q wide" onClick={() => open(<GroupReport g={g} />)}>Report who did what</button></div></div></div></>;
}
const Summary = ({ g }: { g: Row<"groups"> }) => {
  const { d, today, close, toast } = useApp(), text = summary(d, g, today);
  const copy = async () => { try { await navigator.clipboard.writeText(text); close(); toast("Summary copied"); } catch { toast("Copying isn’t allowed here. Press and hold the text instead."); } };
  return <div className="stack"><h2 id="dt">Summary to send</h2><pre id="sum">{text}</pre><div className="two"><button className="btn q" onClick={close}>Close</button><button className="btn" onClick={copy}>Copy</button></div></div>;
};
const three = (n: number) => String(Number(n.toFixed(3)));
/** Scores in the order the runs were made. The list below it holds the same numbers. */
function Scores({ runs }: { runs: Row<"experiments">[] }) {
  const { today } = useApp(), [at, setAt] = useState<number | null>(null), v = runs.map((r) => r.score!), hi = Math.max(...v), lo = Math.min(...v), last = runs.length - 1, i = Math.min(at ?? last, last);
  const x = (k: number) => (k / last) * 100, y = (n: number) => (hi === lo ? 50 : 8 + ((hi - n) / (hi - lo)) * 84);
  const near = (e: { clientX: number; currentTarget: HTMLElement }) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.min(last, Math.max(0, Math.round(((e.clientX - b.left) / b.width) * last)))); };
  return <div className="card" style={{ marginBottom: 10 }}><p className="m">{at === null ? "Latest score" : dayLabel(runs[i].date, today)}, {runs[i].title}</p><p className="big">{three(v[i])}</p>
    <div className="chart"><div className="plot" role="img" aria-label={`Scores of ${runs.length} runs. First ${three(v[0])}, latest ${three(v[last])}, highest ${three(hi)}, lowest ${three(lo)}.`} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{(hi === lo ? [hi] : [hi, lo]).map((n) => <path key={n} className="grid" d={`M0 ${y(n)}H100`} />)}<path d={`M${v.map((n, k) => `${x(k)} ${y(n)}`).join("L")}`} /></svg>
      {v.map((n, k) => <i key={runs[k].id} className={k === i ? "on" : ""} style={{ left: `${x(k)}%`, top: `${y(n)}%` }} />)}</div>
      {(hi === lo ? [hi] : [hi, lo]).map((n) => <small key={n} style={{ top: `${y(n)}%` }}>{three(n)}</small>)}</div>
    <div className="h m"><span>First run</span><span style={{ marginRight: 52 }}>Latest</span></div></div>;
}
export function Thesis() {
  const { d, open, act } = useApp(), tabs = useResearchTabs(), steps = d.steps.slice().sort((a, b) => a.order - b.order), pc = progress(steps), next = steps.find((s) => !s.done), done = steps.filter((s) => s.done).length;
  const exps = d.experiments.slice().sort((a, b) => b.date.localeCompare(a.date)), runs = exps.filter((e) => e.score !== undefined).reverse(), chapters = d.chapters.slice().sort((a, b) => a.order - b.order);
  return <><Head title="Research" /><Tabs items={tabs} current="thesis" /><Link onClick={() => go("workspace")}>Thesis profile, meetings and research records</Link><div className="col split"><div className="col">
    <section className="card"><div className="h"><div><p className="m">Thesis progress</p><p className="big">{pc}%</p></div><p className="m" style={{ textAlign: "end" }}>{done} of {steps.length} steps done{next && <><br />Next: {next.title}</>}</p></div><div style={{ marginTop: 12 }}><Bar v={pc} /></div></section>
    <Section title="Steps" right={<Link onClick={() => open(<StepForm />)}>Add</Link>}>{steps.length ? <List>{steps.map((s) => <TickRow key={s.id} title={s.title} on={s.done} onOpen={() => open(<StepForm x={s} />)} onTick={() => act(s.done ? "Step reopened" : "Step done", (w) => w.patch("steps", s.id, { done: !s.done }))} />)}</List> : <Empty>No steps yet.</Empty>}</Section>
    <Section title="Report" right={<Link onClick={() => open(<ChapterForm />)}>Add</Link>}>{chapters.length ? <List>{chapters.map((c) => <button className="row" key={c.id} onClick={() => open(<ChapterForm x={c} />)}><span className="g"><h3 style={{ marginBottom: 6 }}>{c.title}</h3><Bar v={c.progress} /></span><b>{c.progress}%</b></button>)}</List> : <Empty>No chapters yet.</Empty>}</Section></div>
    <div className="col"><Meetings owner="thesis" title="Meetings and log" /><ReadingLink of="thesis" />
      <Section title="Code and experiments" right={<Link onClick={() => open(<ExperimentForm />)}>Add</Link>}>{runs.length > 1 && <Scores runs={runs} />}{exps.length ? <List>{exps.map((e) => <button className="row ends" key={e.id} onClick={() => open(<ExperimentForm x={e} />)}><Tile date={e.date} /><span className="g"><h3>{e.title}</h3>{e.settings && <small className="pre">{e.settings}</small>}{e.result && <p className="pre">{e.result}</p>}</span>{e.score !== undefined && <b>{three(e.score)}</b>}</button>)}</List> : <Empty>Write down each run: what you tried, the settings and the result.</Empty>}{exps.length > 1 && <div className="two" style={{ marginTop: 10 }}><button className="btn q" onClick={() => open(<CompareRuns />)}>Compare two</button><button className="btn q" onClick={() => open(<RunTable />)}>Table for thesis</button></div>}</Section>
      <Section title="Links" right={<Link onClick={() => open(<LinkForm />)}>Add</Link>}>{d.links.length ? <List>{d.links.map((l) => <div className="row" key={l.id}>{/^https?:\/\//i.test(l.url) ? <a className="g" href={l.url} target="_blank" rel="noopener noreferrer">{l.title}</a> : <span className="g">{l.title}</span>}<Link onClick={() => open(<LinkForm x={l} />)}>Edit</Link></div>)}</List> : <Empty>Keep your code repository, report and dataset links here.</Empty>}</Section></div></div></>;
}
export const Missing = ({ back }: { back: string }) => <><Head title="Not found" back={back} /><Empty>This was deleted.</Empty></>;
