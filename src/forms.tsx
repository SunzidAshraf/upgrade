import { weighted } from "./academic";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { parse, addDays, clock, dayLabel, DAYS, minutes } from "./dates";
import { plain, rank } from "./credits";
import { nextMeeting } from "./logic";
import { GRADES, type Row } from "./model";
import { freeTimes, studyDays } from "./plan";
import { uid, type Writer } from "./store";
import { go, Ic, Link, Title, useApp, type App, type IconName } from "./ui";

/** For the degree plan. UpGrade knows BRACU’s courses, so choosing by hand is rarely needed. */
export const COUNTS: [string, string][] = [["", "Decide for me"], ["core", "Required course"], ["elective", "Elective"], ["outside", "Elective from outside"], ["thesis", "Thesis or project"], ["none", "Doesn’t count"]];
type Values = Record<string, string>;
export type Field = {
  k: string; label: string; type?: "text" | "date" | "time" | "number" | "email" | "url" | "area" | "select";
  value?: string | number; required?: boolean; options?: [string, string][]; max?: number; min?: number; half?: boolean; when?: (v: Values) => boolean;
};
export function Form({ title, fields, note, check, save, remove, done = "Saved", then, aid }: {
  title: string; fields: Field[]; note?: string; check?: (v: Values) => string | undefined;
  save: (w: Writer, v: Values) => Promise<void> | void; remove?: { label: string; run: (w: Writer) => Promise<void> | void; then?: string }; done?: string;
  /** Where to go after saving. */ then?: string;
  /** Extra help under the fields; it can fill them in. */ aid?: (v: Values, set: (part: Values) => void) => ReactNode;
}) {
  const { act, close } = useApp();
  const [v, setV] = useState<Values>(() => Object.fromEntries(fields.map((f) => [f.k, String(f.value ?? (f.type === "select" ? f.options?.[0]?.[0] ?? "" : ""))])));
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (label: string, fn: (w: Writer) => Promise<void> | void) => { setBusy(true); const ok = await act(label, fn); setBusy(false); if (ok) close(); return ok; };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]));
    const blank = fields.find((f) => f.required && (!f.when || f.when(v)) && !clean[f.k]);
    const problem = blank ? `Fill in “${blank.label}”.` : check?.(clean);
    if (problem) return setError(problem);
    if (await run(done, (w) => save(w, clean)) && then) go(then);
  };
  const input = (f: Field) => {
    const p = { id: `f-${f.k}`, name: f.k, value: v[f.k], required: f.required, onChange: (e: { target: { value: string } }) => { setError(""); setV({ ...v, [f.k]: e.target.value }); } };
    return (
      <label className="f" key={f.k} htmlFor={p.id} style={f.half ? undefined : { gridColumn: "1 / -1" }}>{f.label}
        {f.type === "area" ? <textarea rows={3} maxLength={5000} {...p} />
          : f.type === "select" ? <select {...p}>{f.options!.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          : <input type={f.type ?? "text"} autoComplete="off" maxLength={f.type === "text" || !f.type ? 300 : undefined} min={f.min} max={f.max} step={f.type === "number" ? "any" : undefined} inputMode={f.type === "number" ? "decimal" : undefined} {...p} />}
      </label>
    );
  };
  return (
    <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
      <h2 id="dt">{title}</h2>
      <div className="two">{fields.filter((f) => !f.when || f.when(v)).map(input)}</div>
      {aid?.(v, (part) => { setError(""); setV((o) => ({ ...o, ...part })); })}
      {note && <p className="m">{note}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn" disabled={busy}>Save</button></div>
      {remove && <Link warn onClick={async () => { if (await run("Deleted", remove.run) && remove.then) go(remove.then); }}>{remove.label}</Link>}
    </form>
  );
}
const num = (s: string) => Number(s) || 0;
/** Takes courses out of the degree plan once they are real courses. A thesis can be planned in parts, so only the earliest one goes. */
export const unplan = async (w: Writer, codes: string[]) => { const plans = (await w.all("plans")).sort((a, b) => (rank(a.semester) ?? 1e6) - (rank(b.semester) ?? 1e6)); for (const c of new Set(codes.map(plain))) { const p = c && plans.find((x) => plain(x.code) === c); if (p) await w.del("plans", p.id); } };
const touch = async (w: Writer, owner: string, app: App) => { await w.patch("papers", owner, { touched: app.today }); await w.patch("groups", owner, { touched: app.today }); };

export const TaskForm = ({ x, paperId = "" }: { x?: Row<"tasks">; paperId?: string }) => {
  const app = useApp();
  return <Form title={x ? "Task" : "New task"} fields={[
    { k: "title", label: "What needs doing?", required: true, value: x?.title }, { k: "date", label: "Day", type: "date", required: true, value: x?.date ?? app.today },
    ...(app.shown("papers") && app.d.papers.length ? [{ k: "paperId", label: "Belongs to", type: "select" as const, value: x?.paperId ?? paperId, options: [["", "Just me"], ...app.d.papers.map((p) => [p.id, p.title])] as [string, string][] }] : []),
  ]} save={async (w, v) => { const p = v.paperId ?? x?.paperId ?? ""; await w.put("tasks", { id: x?.id ?? uid(), done: x?.done ?? false, title: v.title, date: v.date, paperId: p }); if (p) await touch(w, p, app); }}
    remove={x && { label: "Delete task", run: (w) => w.del("tasks", x.id) }} />;
};
const WHAT = { exam: "exam", duty: "exam duty", assignment: "assignment" };
const STEPS = { exam: ["Read and make notes", "Practise questions", "Go over the weak parts"], assignment: ["Read the task and plan", "Write a first draft", "Check and hand in"] };
/** Splits the work before an exam or deadline into tasks on the quietest days. Nothing is added until you say so. */
export function StudyPlan({ e }: { e: Row<"events"> }) {
  const { d, today, act, close } = useApp(), [text, setText] = useState(STEPS[e.kind as "exam"].join("\n")), [moved, setMoved] = useState<Record<number, string>>({}), [error, setError] = useState(""), saving = useRef(false);
  const steps = text.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 20), days = studyDays(d, today, e.date, steps.length).map((x, i) => moved[i] ?? x);
  const save = async () => {
    if (!steps.length) return setError("Write at least one step.");
    if (days.some((x) => !x)) return setError("Choose a day for every step.");
    if (saving.current) return;
    saving.current = true;
    if (await act(steps.length === 1 ? "Task added" : `${steps.length} tasks added`, async (w) => { await Promise.all(steps.map((s, i) => w.put("tasks", { id: uid(), title: `${e.title}: ${s}`, date: days[i], done: false, paperId: "" }))); })) close();
    saving.current = false;
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(x) => { x.preventDefault(); void save(); }}><Title>Plan the work</Title><p className="m">{e.title}, {dayLabel(e.date, today)}. These are the quietest days before it.</p>
    <label className="f" htmlFor="steps">Steps, one on each line<textarea id="steps" rows={4} maxLength={2000} value={text} onChange={(x) => { setError(""); setText(x.target.value); }} /></label>
    <div className="card list">{steps.map((s, i) => <label className="row" htmlFor={`day-${i}`} key={i}><span className="g">{s}</span><input className="num wide-num" id={`day-${i}`} type="date" min={today} max={e.date} value={days[i]} onChange={(x) => { setError(""); setMoved((o) => ({ ...o, [i]: x.target.value })); }} /></label>)}</div>
    {error && <p className="err" role="alert">{error}</p>}<div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn">{steps.length ? `Add ${steps.length} task${steps.length === 1 ? "" : "s"}` : "Add"}</button></div></form>;
}
/** Free hours in your own week. A tap fills in the date and time. */
const FreeTimes = ({ from, skip, now, set }: { from: string; skip?: string; now: Values; set: (p: Values) => void }) => {
  const { d, today } = useApp(), [on, setOn] = useState(false), l = on ? freeTimes(d, from, skip) : [];
  if (!on) return <p style={{ margin: "-8px 0" }}><Link onClick={() => setOn(true)}>Find a time I’m free</Link></p>;
  return <div className="stack"><p className="m">{l.length ? "Free in your week. Fridays are left out." : "No free hour between 9 AM and 9 PM in the next days."}</p><div className="stages">{l.map((x) => <button type="button" key={x.date + x.time} aria-pressed={now.date === x.date && now.time === x.time} onClick={() => set(x)}>{dayLabel(x.date, today)}, {clock(x.time)}</button>)}</div></div>;
};
export const EventForm = ({ x, kind, course }: { course?:Row<"courses">; x?: Row<"events">; kind: "exam" | "duty" | "assignment" }) => {
  const { today, open,d } = useApp(), k = x?.kind ?? kind;
  return <Form title={x ? `Edit ${WHAT[k as "exam"]}` : `New ${WHAT[k as "exam"]}`} fields={[
    {k:"course",label:"Link to course",type:"select",value:x?.owner ?? course?.id,options:[["","No course"],...d.courses.map(c=>[c.id,c.code+" "+c.semester] as [string,string])]},
    ...(k === "assignment" ? [] : [{ k: "kind", label: "Type", type: "select" as const, value: k, options: [["exam", "My exam"], ["duty", "Exam duty"]] as [string, string][] }]),
    { k: "title", label: k === "assignment" ? "Course and assignment" : "Course or exam", required: true, value: x?.title },
    { k: "date", label: "Date", type: "date", required: true, half: true, value: x?.date ?? addDays(today, 7) }, { k: "time", label: "Time", type: "time", required: true, half: true, value: x?.time ?? (k === "assignment" ? "23:59" : "18:30") },
    {k:"repeat",label:"Number of weekly occurrences",type:"number",min:1,max:52,value:1,when:()=>!x},
    { k: "place", label: k === "assignment" ? "Notes" : "Room, syllabus and notes", type: "area", value: x?.place },
  ]} aid={x && k !== "duty" && !x.done && x.date > today ? () => <p style={{ margin: "-8px 0" }}><Link onClick={() => open(<StudyPlan e={x} />)}>Plan the work on quiet days</Link></p> : undefined}
    note={k === "duty" ? "Reminders come the day before and an hour before." : "A reminder comes the day before."}
    check={v=>!Number.isInteger(+v.repeat)||+v.repeat<1?"Use a whole number of weeks.":undefined}
    save={async(w,v)=>{for(let i=0;i<+v.repeat;i++)await w.put("events",{id:x?.id??uid(),owner:v.course,done:x?.done??false,kind:(v.kind as "exam")??"assignment",title:v.title,date:addDays(v.date,i*7),time:v.time,place:v.place})}}
    remove={x && { label: `Delete ${WHAT[k as "exam"]}`, run: (w) => w.del("events", x.id) }} />;
};
export const MeetingForm = ({ x, owner }: { x?: Row<"events">; owner?: string }) => {
  const { d, today, shown } = useApp();
  const options: [string, string][] = [...(shown("groups") ? d.groups.map((g) => [g.id, g.name] as [string, string]) : []), ...(shown("thesis") ? [["thesis", "Thesis supervisor"] as [string, string]] : []), ...(shown("papers") ? d.papers.map((p) => [p.id, `Paper: ${p.title}`] as [string, string]) : []), ["", "Someone else"]];
  return <Form title={x ? "Edit meeting" : "New meeting"} fields={[
    ...(owner === undefined ? [{ k: "owner", label: "With", type: "select" as const, value: x?.owner ?? options[0][0], options }] : []),
    { k: "title", label: "Who or what for?", value: x?.title, required: true, when: (v) => owner === undefined && v.owner === "" },
    { k: "date", label: "Date", type: "date", required: true, half: true, value: x?.date ?? addDays(today, 1) }, { k: "time", label: "Time", type: "time", required: true, half: true, value: x?.time ?? "15:00" },
    { k: "place", label: "Place or link", value: x?.place },
  ]} aid={(v, set) => <FreeTimes now={v} from={addDays(today, 1)} skip={x?.id} set={set} />} note="Reminders come the day before and an hour before."
    save={(w, v) => { const o = owner ?? v.owner; return w.put("events", { id: x?.id ?? uid(), kind: "meeting", owner: o, title: o ? "" : v.title, date: v.date, time: v.time, place: v.place, done: false }); }}
    remove={x && { label: "Cancel this meeting", run: (w) => w.del("events", x.id) }} />;
};
/** Remembers who finished a group task, also after the task itself is cleared. */
export const finished = (t: Row<"groupTasks">, date: string): Row<"history"> => ({ id: `t-${t.id}`, date, kind: "task", owner: t.groupId, who: t.who, title: t.title });
/** Logs the meeting, clears finished tasks, carries the rest over and sets the next one. */
export const FinishForm = ({ owner }: { owner: string }) => {
  const app = useApp(), { d, today } = app, m = nextMeeting(d.events, owner), group = d.groups.find((g) => g.id === owner);
  const open = d.groupTasks.filter((t) => t.groupId === owner && !t.done);
  return <Form title="Finish meeting" done="Meeting finished" fields={[
    { k: "text", label: "What did you do?", type: "area", required: true },
    { k: "again", label: "Next meeting", type: "select", options: [["yes", "Set it now"], ["no", "Decide later"]] },
    { k: "date", label: "Date", type: "date", half: true, required: true, value: addDays(today, 7), when: (v) => v.again === "yes" }, { k: "time", label: "Time", type: "time", half: true, required: true, value: m?.time ?? "15:00", when: (v) => v.again === "yes" },
    ...(group ? [{ k: "plan", label: "What will you do next time?", type: "area" as const }] : []),
  ]} aid={(v, set) => v.again === "yes" && <FreeTimes now={v} from={addDays(today, 5)} skip={m?.id} set={set} />} note={open.length ? `${open.length} unfinished task${open.length > 1 ? "s" : ""} will carry over.` : undefined}
    save={async (w, v) => {
      // Read again here: a task ticked a moment ago may not be on this screen yet.
      const tasks = (await w.all("groupTasks")).filter((t) => t.groupId === owner), done = tasks.filter((t) => t.done), known = new Set((await w.all("history")).map((h) => h.id));
      await w.put("logs", { id: uid(), owner, date: m && m.date < today ? m.date : today, at: Date.now(), text: v.text + (done.length ? `\nFinished: ${done.map((t) => t.title).join(", ")}.` : "") });
      if (m) await w.del("events", m.id);
      for (const t of done) { if (!known.has(`t-${t.id}`)) await w.put("history", finished(t, today)); await w.del("groupTasks", t.id); }
      for (const t of tasks) if (!t.done) await w.patch("groupTasks", t.id, { carried: true });
      if (group) await w.patch("groups", owner, { plan: v.plan });
      if (v.again === "yes") await w.put("events", { id: uid(), kind: "meeting", owner, title: "", date: v.date, time: v.time, place: m?.place ?? "", done: false });
      await touch(w, owner, app);
    }} />;
};
export const PaperForm = ({ x }: { x?: Row<"papers"> }) => {
  const { today } = useApp();
  return <Form title={x ? "Edit paper" : "New paper or project"} fields={[{ k: "title", label: "Title", required: true, value: x?.title }, { k: "due", label: "Deadline, if any", type: "date", value: x?.due }]}
    save={(w, v) => w.put("papers", { ...(x ?? { id: uid(), stage: 0, code: 0, writing: 0 }), title: v.title, due: v.due, touched: today })}
    remove={x && { label: "Delete this paper, its tasks and notes", then: "papers", run: async (w) => {
      await w.del("papers", x.id);
      // What you read stays useful, so it only loses its project.
      for (const r of await w.all("readings")) if (r.paperId === x.id) await w.patch("readings", r.id, { paperId: "" });
      for (const t of await w.all("tasks")) if (t.paperId === x.id) await w.del("tasks", t.id);
      for (const l of await w.all("logs")) if (l.owner === x.id) await w.del("logs", l.id);
      for (const e of await w.all("events")) if (e.owner === x.id) await w.del("events", e.id);
      for (const h of await w.all("history")) if (h.owner === x.id) await w.del("history", h.id);
    } }} />;
};
export const GroupForm = ({ x }: { x?: Row<"groups"> }) => {
  const { today, d } = useApp();
  return <Form title={x ? "Edit group" : "New group"} fields={[{ k: "name", label: "Group name", required: true, value: x?.name ?? `Group ${d.groups.length + 1}` }, { k: "topic", label: "Topic", value: x?.topic }, { k: "defense", label: "Defense date, if known", type: "date", value: x?.defense }, { k: "plan", label: "Plan for the next meeting", type: "area", value: x?.plan }]}
    save={(w, v) => w.put("groups", { id: x?.id ?? uid(), members: x?.members ?? [], name: v.name, topic: v.topic, defense: v.defense, plan: v.plan, touched: today })}
    remove={x && { label: "Delete this group, its tasks and meetings", then: "groups", run: async (w) => {
      await w.del("groups", x.id);
      for (const t of await w.all("groupTasks")) if (t.groupId === x.id) await w.del("groupTasks", t.id);
      for (const l of await w.all("logs")) if (l.owner === x.id) await w.del("logs", l.id);
      for (const e of await w.all("events")) if (e.owner === x.id) await w.del("events", e.id);
      for (const h of await w.all("history")) if (h.owner === x.id) await w.del("history", h.id);
    } }} />;
};
export const MemberForm = ({ g, i }: { g: Row<"groups">; i?: number }) => {
  const m = i === undefined ? undefined : g.members[i];
  return <Form title={m ? "Edit member" : "New member"} fields={[{ k: "name", label: "Name", required: true, value: m?.name }, { k: "email", label: "Email", type: "email", value: m?.email }]}
    save={async (w, v) => {
      // A corrected name follows the person's tasks, unless someone else has the same name.
      if (m && m.name !== v.name && g.members.filter((y) => y.name === m.name).length === 1) {
        for (const t of await w.all("groupTasks")) if (t.groupId === g.id && t.who === m.name) await w.patch("groupTasks", t.id, { who: v.name });
        for (const h of await w.all("history")) if (h.owner === g.id && h.who === m.name) await w.patch("history", h.id, { who: v.name });
      }
      await w.patch("groups", g.id, { members: m ? g.members.map((y, j) => (j === i ? { name: v.name, email: v.email } : y)) : [...g.members, { name: v.name, email: v.email }] });
    }}
    remove={m && { label: "Remove from group", run: (w) => w.patch("groups", g.id, { members: g.members.filter((_, j) => j !== i) }) }} />;
};
export const GroupTaskForm = ({ g, x }: { g: Row<"groups">; x?: Row<"groupTasks"> }) => {
  const app = useApp(), who = ["Whole group", ...g.members.map((m) => m.name)];
  if (x && !who.includes(x.who)) who.push(x.who);
  return <Form title={x ? "Edit task" : "New task"} fields={[{ k: "title", label: "What should they do?", required: true, value: x?.title }, { k: "who", label: "For", type: "select", value: x?.who, options: who.map((n) => [n, n]) }]}
    save={async (w, v) => { await w.put("groupTasks", { id: x?.id ?? uid(), groupId: g.id, done: x?.done ?? false, carried: x?.carried ?? false, title: v.title, who: v.who }); if (x?.done) await w.patch("history", `t-${x.id}`, { title: v.title, who: v.who }); await touch(w, g.id, app); }}
    remove={x && { label: "Delete task", run: async (w) => { await w.del("groupTasks", x.id); await w.del("history", `t-${x.id}`); } }} />;
};
export const LogForm = ({ owner, x }: { owner: string; x?: Row<"logs"> }) => {
  const app = useApp();
  return <Form title={x ? "Edit note" : "New note"} fields={[{ k: "text", label: "What happened?", type: "area", required: true, value: x?.text }, { k: "date", label: "Date", type: "date", required: true, value: x?.date ?? app.today }]}
    save={async (w, v) => { await w.put("logs", { id: x?.id ?? uid(), owner, at: x?.at ?? Date.now(), text: v.text, date: v.date }); await touch(w, owner, app); }}
    remove={x && { label: "Delete note", run: (w) => w.del("logs", x.id) }} />;
};
export const StepForm = ({ x }: { x?: Row<"steps"> }) => {
  const { d } = useApp();
  return <Form title={x ? "Edit step" : "New step"} fields={[{ k: "title", label: "Step", required: true, value: x?.title }]}
    save={(w, v) => w.put("steps", { id: x?.id ?? uid(), done: x?.done ?? false, order: x?.order ?? Math.max(0, ...d.steps.map((s) => s.order)) + 1, title: v.title })}
    remove={x && { label: "Delete step", run: (w) => w.del("steps", x.id) }} />;
};
export const ExperimentForm = ({ x }: { x?: Row<"experiments"> }) => {
  const { today } = useApp();
  return <Form title={x ? "Edit experiment" : "New experiment"} fields={[{ k: "title", label: "What did you try?", required: true, value: x?.title }, { k: "settings", label: "Settings", type: "area", value: x?.settings }, { k: "result", label: "Result", type: "area", value: x?.result }, { k: "score", label: "Main score, if any", type: "number", half: true, value: x?.score }, { k: "date", label: "Date", type: "date", required: true, half: true, value: x?.date ?? today }]}
    note="Use the same measure every time, such as accuracy. Two or more scores make a chart."
    save={(w, v) => w.put("experiments", { ...(v.score === "" ? {} : { score: num(v.score) }), id: x?.id ?? uid(), title: v.title, settings: v.settings, result: v.result, date: v.date })} remove={x && { label: "Delete experiment", run: (w) => w.del("experiments", x.id) }} />;
};
export const ChapterForm = ({ x }: { x?: Row<"chapters"> }) => {
  const { d } = useApp();
  return <Form title={x ? "Edit chapter" : "New chapter"} fields={[{ k: "title", label: "Chapter", required: true, value: x?.title }, { k: "progress", label: "How much is written, %", type: "number", min: 0, max: 100, value: x?.progress ?? 0 }]}
    save={(w, v) => w.put("chapters", { id: x?.id ?? uid(), order: x?.order ?? Math.max(0, ...d.chapters.map((c) => c.order)) + 1, title: v.title, progress: Math.min(100, Math.max(0, num(v.progress))) })}
    remove={x && { label: "Delete chapter", run: (w) => w.del("chapters", x.id) }} />;
};
export const LinkForm = ({ x }: { x?: Row<"links"> }) => (
  <Form title={x ? "Edit link" : "New link"} fields={[{ k: "title", label: "Name", required: true, value: x?.title }, { k: "url", label: "Web address", type: "url", required: true, value: x?.url ?? "https://" }]}
    check={(v) => (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v.url) ? undefined : "The address should start with https://")}
    save={(w, v) => w.put("links", { id: x?.id ?? uid(), title: v.title, url: v.url })} remove={x && { label: "Delete link", run: (w) => w.del("links", x.id) }} />
);
export const SlotForm = ({ x, course }: { x?: Row<"slots">; course?: Row<"courses"> }) => {
  const {d}=useApp();
  return (
  <Form title={x ? "Edit weekly time" : "New weekly time"} fields={[
    { k: "kind", label: "Type", type: "select", half: true, value: x?.kind, options: [["class", "Class"], ["consultation", "Consultation"]] }, { k: "day", label: "Day", type: "select", half: true, value: x?.day, options: DAYS.map((n, i) => [String(i), n]) },
    { k: "title", label: "Course or name", required: true, value: x?.title ?? course?.code }, { k: "start", label: "Starts", type: "time", required: true, half: true, value: x?.start ?? "18:30" }, { k: "end", label: "Ends", type: "time", required: true, half: true, value: x?.end ?? "21:30" }, { k: "place", label: "Room", value: x?.place },
    {k:"once",label:"One-off or makeup class date (overrides weekday)",type:"date",value:x?.once},
    {k:"skip",label:"Skip dates (YYYY-MM-DD, comma-separated)",value:x?.skip},
    {k:"termId",label:"Semester",type:"select",value:x?.termId,options:[["","Every week"],...d.journal.filter(j=>j.kind==="term").map(j=>[j.id,j.fields.title] as [string,string])]},
    {k:"courseId",label:"Link to course",type:"select",value:x?.courseId ?? course?.id,options:[["","No course"],...d.courses.map(c=>[c.id,c.code+" "+c.semester] as [string,string])]},
  ]} note="Choose a semester to skip holidays and stop after the last week." check={(v) => v.skip && v.skip.split(/[,\s]+/).some(s=>!/^\d{4}-\d\d-\d\d$/.test(s))?"Check skipped dates.":(minutes(v.end) > minutes(v.start) ? undefined : "The end time should be after the start time.")}
    save={(w, v) => w.put("slots", { id: x?.id ?? uid(), termId:v.termId || undefined, courseId:v.courseId || undefined, once:v.once||undefined,skip:v.skip||undefined,kind: v.kind as "class", day:v.once?parse(v.once).getDay():num(v.day), title: v.title, start: v.start, end: v.end, place: v.place })} remove={x && { label: "Delete from the week", run: (w) => w.del("slots", x.id) }} />
); };
export const CourseForm = ({ x, finished }: { x?: Row<"courses">; finished?: boolean }) => {
  const { d } = useApp(), rules = d.degree[0] && d.degree[0].program !== "other";
  return <Form title={x ? "Edit course" : "New course"} fields={[
    { k: "code", label: "Code", required: true, half: true, value: x?.code }, { k: "credits", label: "Credits", type: "number", min: 0, max: 30, required: true, half: true, value: x?.credits ?? 3 }, { k: "name", label: "Course name", value: x?.name },
    { k: "semester", label: "Semester", required: true, value: x?.semester ?? "Spring 2027" }, { k: "finished", label: "Status", type: "select", half: true, value: x?.finished ?? finished ? "yes" : "no", options: [["no", "Taking it now"], ["yes", "Finished"]] },
    { k: "grade", label: "Grade", type: "select", half: true, value: x?.grade ?? "A", options: GRADES.map((g) => [g[0], `${g[0]} (${g[1].toFixed(1)})`]) },
    ...(rules ? [{ k: "counts", label: "Counts in your degree as", type: "select" as const, value: x?.counts ?? "", options: COUNTS }] : []),
  ]} note="While you are taking it, the grade is what you expect." check={(v) => (num(v.credits) >= 0 && num(v.credits) <= 30 ? undefined : "Credits should be between 0 and 30.")}
    save={async (w, v) => {
      const counts = (rules ? v.counts || undefined : x?.counts) as Row<"courses">["counts"];
      await w.put("courses", { id: x?.id ?? uid(), items: x?.items ?? [], code: v.code, name: v.name, credits: num(v.credits), semester: v.semester, finished: v.finished === "yes", grade: v.grade, ...(counts ? { counts } : {}) });
      // A course you add is no longer only planned.
      if (!x) await unplan(w, [v.code]);
    }}
    remove={x && { label: "Delete course and its marks", then: "grades", run: (w) => w.del("courses", x.id) }} />;
};
export const MarkForm = ({ c, i }: { c: Row<"courses">; i?: number }) => {
  const m = i === undefined ? undefined : c.items[i], others = c.items.reduce((a, y, j) => a + (j === i ? 0 : y.outOf), 0);
  const calculate=(v:Values)=>weighted(v.raw,+v.maxRaw,+v.best,+v.outOf);
  return <Form title={m ? "Edit mark" : "New mark"} fields={[{ k: "name", label: "Quiz, midterm, final…", required: true, value: m?.name }, { k: "outOf", label: "Counts for", type: "number", min: 0, max: 100, required: true, half: true, value: m?.outOf }, { k: "got", label: "You got", type: "number", min: 0, max: 100, half: true, value: m?.got ?? "", when:v=>v.mode!=="raw" },
    {k:"mode",label:"Scoring",type:"select",value:m?.raw?"raw":"points",options:[["points","Already weighted"],["raw","Convert raw scores"]]},
    {k:"raw",label:"Scores, separated by commas",value:m?.raw,when:v=>v.mode==="raw"},
    {k:"maxRaw",label:"Maximum per score",type:"number",min:0,required:true,value:m?.maxRaw,when:v=>v.mode==="raw"},
    {k:"best",label:"Keep best N (blank for all)",type:"number",min:1,value:m?.best,when:v=>v.mode==="raw"},
    {k:"minimum",label:"Minimum required (%)",type:"number",min:0,max:100,value:m?.minimum}
  ]} aid={v=>v.mode==="raw" && v.raw && calculate(v)!==null ? <p>Weighted contribution {calculate(v)} / {v.outOf}</p>:null}
    note={`All parts of a course add up to 100. ${Math.max(0, 100 - others)} left to give out. Leave “You got” empty until you know it.`}
    check={(v) => { if(v.mode==="raw" && (Number(v.maxRaw)<=0 || (v.raw && calculate(v)===null))) return "Check scores, maximum and how many to keep."; const o = num(v.outOf), g = v.mode==="raw"?0:num(v.got); return o <= 0 ? "“Counts for” should be more than 0." : others + o > 100 ? `That makes ${others + o}. The parts should add up to 100.` : g < 0 || g > o ? `“You got” should be between 0 and ${o}.` : undefined; }}
    save={(w, v) => { const y = { name: v.name, outOf: num(v.outOf), minimum:v.minimum?+v.minimum:undefined, ...(v.mode==="raw"?{got:v.raw?calculate(v):null,raw:v.raw,maxRaw:+v.maxRaw,best:v.best?+v.best:undefined}:{got:v.got === "" ? null : num(v.got)}) }; return w.patch("courses", c.id, { items: m ? c.items.map((z, j) => (j === i ? y : z)) : [...c.items, y] }); }}
    remove={m && { label: "Delete mark", run: (w) => w.patch("courses", c.id, { items: c.items.filter((_, j) => j !== i) }) }} />;
};
export const BillForm = ({ x }: { x?: Row<"bills"> }) => {
  const { d } = useApp(), last = d.bills.slice().sort((a, b) => b.order - a.order)[0];
  return <Form title={x ? "Edit semester bill" : "New semester bill"} fields={[
    { k: "name", label: "Semester", required: true, value: x?.name ?? (last ? "" : "Spring 2027") }, { k: "credits", label: "Credits", type: "number", min: 0, max: 60, required: true, half: true, value: x?.credits }, { k: "perCredit", label: "Fee per credit", type: "number", min: 0, required: true, half: true, value: x?.perCredit ?? last?.perCredit ?? 6600 },
    { k: "waiver", label: "Waiver, %", type: "number", min: 0, max: 100, half: true, value: x?.waiver ?? last?.waiver ?? 0 }, { k: "semesterFee", label: "Semester fee", type: "number", min: 0, half: true, value: x?.semesterFee ?? last?.semesterFee ?? "" }, { k: "other", label: "Other fees, such as admission", type: "number", min: 0, value: x?.other ?? "" },
  ]} note="The waiver only reduces the per-credit tuition. Check the amounts against your payslip." check={(v) => (["credits", "perCredit", "waiver", "semesterFee", "other"].some((k) => num(v[k]) < 0) || num(v.waiver) > 100 || num(v.credits) > 60 ? "Check the amounts. The waiver goes up to 100% and credits up to 60." : undefined)}
    save={(w, v) => w.put("bills", { id: x?.id ?? uid(), order: x?.order ?? (last?.order ?? 0) + 1, name: v.name, credits: num(v.credits), perCredit: num(v.perCredit), waiver: num(v.waiver), semesterFee: num(v.semesterFee), other: num(v.other) })}
    remove={x && { label: "Delete this semester and its payments", run: async (w) => { await w.del("bills", x.id); for (const p of await w.all("payments")) if (p.billId === x.id) await w.del("payments", p.id); } }} />;
};
export const PaymentForm = ({ billId, x }: { billId: string; x?: Row<"payments"> }) => {
  const { today } = useApp();
  return <Form title={x ? "Edit payment" : "New payment"} fields={[{ k: "amount", label: "Amount, Tk", type: "number", min: 1, required: true, half: true, value: x?.amount }, { k: "date", label: "Date", type: "date", required: true, half: true, value: x?.date ?? today }, { k: "note", label: "Note", value: x?.note }]}
    check={(v) => (num(v.amount) > 0 ? undefined : "Enter an amount above 0.")} save={(w, v) => w.put("payments", { id: x?.id ?? uid(), billId, amount: num(v.amount), date: v.date, note: v.note })} remove={x && { label: "Delete payment", run: (w) => w.del("payments", x.id) }} />;
};
export const DateForm = ({ x }: { x?: Row<"dates"> }) => {
  const { today } = useApp();
  return <Form title={x ? "Edit date" : "New date"} fields={[{ k: "title", label: "What is it?", required: true, value: x?.title }, { k: "date", label: "Date", type: "date", required: true, value: x?.date ?? today }]}
    save={(w, v) => w.put("dates", { id: x?.id ?? uid(), title: v.title, date: v.date })} remove={x && { label: "Delete date", run: (w) => w.del("dates", x.id) }} />;
};
export const AddSheet = () => {
  const { open, close, shown } = useApp();
  const items: [IconName, string, () => void, boolean][] = [["task", "Task", () => open(<TaskForm />), true], ["meeting", "Meeting", () => open(<MeetingForm />), true], ["exam", "Exam", () => open(<EventForm kind={shown("exams") ? "exam" : "duty"} />), shown("exams") || shown("duties")], ["assignment", "Assignment", () => open(<EventForm kind="assignment" />), shown("assignments")]];
  return <><div className="h" style={{ marginBottom: 14 }}><h2 id="dt">Add</h2><Link onClick={close}>Close</Link></div><div className="pick">{items.filter((i) => i[3]).map(([n, t, f]) => <button key={t} className="card" onClick={f}><Ic n={n} />{t}</button>)}</div></>;
};
export const editEvent = (e: Row<"events">) => (e.kind === "meeting" ? <MeetingForm x={e} /> : <EventForm x={e} kind={e.kind} />);
