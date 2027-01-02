import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ChapterForm, CourseForm, DateForm, ExperimentForm, LinkForm, LogForm, SlotForm, StepForm, TaskForm, editEvent } from "./forms";
import { PlanForm } from "./Degree";
import { ReadingForm } from "./Reading";
import type { Row, Table } from "./model";
import { grouped, marked, search, terms, type Hit } from "./find";
import { Empty, Head, Icon, Link, List, Section, go, searchFrom, useApp } from "./ui";

// Kept while the app is open, so coming back from a result shows the same list.
let last = "";
const Marked = ({ text, words }: { text: string; words: string[] }) => <>{marked(text, words).map(([t, on], i) => (on ? <mark key={i}>{t}</mark> : t))}</>;
export function Search() {
  const { d, s, today, open } = useApp(), [q, setQ] = useState(last), [all, setAll] = useState<string[]>([]), box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); box.current?.select(); }, []);
  const query=useDeferredValue(q), words = terms(query), hits = useMemo(() => search(d, query, today, s.hidden), [d, query, today, s.hidden]), groups = grouped(hits);
  const show = (h: Hit) => {
    if (h.to) return go(h.to);
    const x = (d[h.table as Table] as { id: string }[]).find((r) => r.id === h.id);
    if (!x) return;
    const forms: Partial<Record<Table, () => React.ReactNode>> = {
      tasks: () => <TaskForm x={x as Row<"tasks">} />, events: () => editEvent(x as Row<"events">), logs: () => <LogForm owner={(x as Row<"logs">).owner} x={x as Row<"logs">} />, readings: () => <ReadingForm x={x as Row<"readings">} />,
      steps: () => <StepForm x={x as Row<"steps">} />, chapters: () => <ChapterForm x={x as Row<"chapters">} />, experiments: () => <ExperimentForm x={x as Row<"experiments">} />, links: () => <LinkForm x={x as Row<"links">} />,
      courses: () => <CourseForm x={x as Row<"courses">} />, plans: () => <PlanForm x={x as Row<"plans">} />, slots: () => <SlotForm x={x as Row<"slots">} />, dates: () => <DateForm x={x as Row<"dates">} />,
    };
    const form = forms[h.table]?.();
    if (form) open(form);
  };
  return <><Head title="Search" back={searchFrom()} />
    <form role="search" className="search" onSubmit={(e) => { e.preventDefault(); const h = (query===q?groups:grouped(search(d,q,today,s.hidden)))[0]?.hits[0]; if (h) { box.current?.blur(); show(h); } }}><Icon n="search" /><input ref={box} type="search" aria-label="Search everything" placeholder="Search everything" enterKeyHint="search" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} value={q} onChange={(e) => { last = e.target.value; setQ(last); setAll([]); }} />{q && <button type="button" className="back" aria-label="Clear" onClick={() => { last = ""; setQ(""); box.current?.focus(); }}><Icon n="close" /></button>}</form>
    <p className="sr" role="status">{words.length ? `${hits.length} result${hits.length === 1 ? "" : "s"}` : ""}</p>
    {!words.length ? <Empty>Find a task, meeting note, student, paper, course or exam. A few letters of any word are enough.</Empty> : !hits.length ? <Empty>Nothing found. Try fewer letters or another word.</Empty>
      : <div className="col found">{groups.map((g) => <Section key={g.name} title={g.name} right={<span className="m">{g.hits.length}</span>}><List>{g.hits.slice(0, all.includes(g.name) ? 200 : 5).map((h) => <button className="row" key={h.table + h.id} onClick={() => show(h)}><span className="g"><h3><Marked text={h.title} words={words} /></h3>{h.sub && <small><Marked text={h.sub} words={words} /></small>}{h.text && <p className="m"><Marked text={h.text} words={words} /></p>}</span><Icon n="go" /></button>)}</List>{g.hits.length > 5 && !all.includes(g.name) && <Link onClick={() => setAll([...all, g.name])}>Show all {g.hits.length}</Link>}</Section>)}</div>}</>;
}
