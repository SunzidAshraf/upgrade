import { Brief } from "./Workspace";
import { inSession } from "./academic";
import { useEffect, useState } from "react";
import { clock, countdown, daysBetween, longDay, minutes, parse } from "./dates";
import { backupDue, byTime, eventShown, eventTitle, nextMeeting, weeksAhead } from "./logic";
import type { Row } from "./model";
import { isApp, remindersAllowed } from "./device";
import { MeetingForm, SlotForm, TaskForm, editEvent } from "./forms";
import { Bar, Empty, Head, Hero, Ic, Icon, Link, List, Rel, Section, Tile, Tick, TickRow, eventSub, go, useApp, type IconName } from "./ui";

type Item = { key: string; start: string; end: string; title: string; sub: string; icon: IconName; open: () => void; plan?: boolean; done?: boolean };

export function EventRow({ e, plain }: { e: Row<"events">; plain?: boolean }) {
  const { d, open, act } = useApp(), title = eventTitle(e, d), work = e.kind === "assignment";
  const page = d.groups.some((g) => g.id === e.owner) ? `group-${e.owner}` : d.papers.some((p) => p.id === e.owner) ? `paper-${e.owner}` : e.owner === "thesis" ? "thesis" : "";
  return (
    <div className={`row ${e.done ? "done" : ""}`}>
      {work && <Tick on={e.done} label={title} onChange={() => act(e.done ? "Marked as not done" : "Marked as done", (w) => w.patch("events", e.id, { done: !e.done }))} />}
      <Tile date={e.date} />
      <button className="g t" onClick={() => (page ? go(page) : open(editEvent(e)))}><h3>{title}</h3><small>{eventSub(e, plain)}{e.place && e.kind !== "meeting" ? `. ${e.place}` : ""}</small></button>
      {!e.done && <Rel date={e.date} alert />}
    </div>
  );
}
export function Today() {
  const { d, s, today, now, shown, open, act, store } = useApp();
  const [blocked, setBlocked] = useState(false), due = backupDue(s.lastBackup, s.started, today);
  useEffect(() => {
    if (!isApp || !s.reminders || store.mode === "demo") return setBlocked(false);
    const f = () => void remindersAllowed().then((ok) => setBlocked(!ok));
    f(); document.addEventListener("visibilitychange", f); addEventListener("upgrade-reminders", f);
    return () => { document.removeEventListener("visibilitychange", f); removeEventListener("upgrade-reminders", f); };
  }, [s.reminders, store]);
  const items: Item[] = [
    ...(shown("week") ? d.slots.filter((c) => c.day === parse(today).getDay() && inSession(d,c,today)).map((c): Item => ({ key: c.id, start: c.start, end: c.end, title: c.title, sub: c.place, icon: c.kind === "class" ? "studies" : "meeting", open: () => open(<SlotForm x={c} />) })) : []),
    ...d.events.filter((e) => e.date === today && eventShown(e, d, s.hidden)).map((e): Item => ({
      key: e.id, start: e.time, end: e.time, title: eventTitle(e, d), sub: [{ meeting: "", exam: "My exam", duty: "Exam duty", assignment: "Due" }[e.kind], e.place].filter(Boolean).join(". "), icon: e.kind, done: e.done,
      plan: d.groups.some((g) => g.id === e.owner), open: () => (d.groups.some((g) => g.id === e.owner) ? go(`group-${e.owner}`) : d.papers.some((p) => p.id === e.owner) ? go(`paper-${e.owner}`) : e.owner === "thesis" ? go("thesis") : open(editEvent(e))),
    })),
  ].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const live = items.filter((x) => !x.done), current = live.find((x) => minutes(x.start) <= now && minutes(x.end) > now), next = live.find((x) => minutes(x.start) > now);
  const still = live.filter((x) => minutes(x.end) > now || minutes(x.start) > now).length;
  const tasks = d.tasks.filter((t) => t.date === today), late = d.tasks.filter((t) => !t.done && t.date < today), left = tasks.filter((t) => !t.done).length;
  const soon = d.events.filter((e) => !e.done && eventShown(e, d, s.hidden) && (e.kind === "assignment" ? e.date !== today : e.date > today) && daysBetween(today, e.date) < 8).sort(byTime);
  const missed = shown("groups") ? d.groups.filter((g) => { const m = nextMeeting(d.events, g.id); return m && m.date < today; }) : [];
  const top = current ?? next;
  const at = `${String(Math.floor(now / 60)).padStart(2, "0")}:${String(now % 60).padStart(2, "0")}`;
  const line = <div className="now" key="now"><span>{clock(at)}</span><i /></div>;
  const firstAhead = items.findIndex((x) => minutes(x.start) > now);
  return <>
    <Head title={longDay(today)} sub={`${still ? `${still} still to come` : "Nothing more on the schedule"}, ${left} task${left === 1 ? "" : "s"} left`} />
    <div className="col split">
      <div className="col">
        {top ? <Hero art><p>{current ? `Now, until ${clock(current.end)}` : `Next, ${countdown(minutes(top.start) - now)}`}</p><h2>{top.title}</h2><p>{clock(top.start)}{top.sub && `, ${top.sub}`}</p><button className="btn" onClick={top.open}>{top.plan ? "Open meeting plan" : "Open"}</button></Hero>
          : <Hero art><h2>{items.length ? "Done for today" : "Nothing scheduled today"}</h2><p>{items.length ? "Nothing else on the schedule." : "Use Add for meetings and exams, or set up your week."}</p>{!d.slots.length && shown("week") && <button className="btn" onClick={() => go("week")}>Set up my week</button>}</Hero>}
        <Brief />
        {items.length > 0 && <Section title="Schedule"><List>{items.flatMap((x, i) => [
          ...(i === firstAhead ? [line] : []),
          <button key={x.key} className={`row ${x.done || (minutes(x.end) <= now && x !== current) ? "past" : ""}`} onClick={x.open}><span className="time">{clock(x.start)}</span><span className="g"><h3>{x.title}</h3>{x.sub && <small>{x.sub}</small>}</span><Ic n={x.icon} /></button>,
        ])}{firstAhead < 0 && line}</List></Section>}
      </div>
      <div className="col">
        <Section title="Tasks" right={<Link onClick={() => open(<TaskForm />)}>Add</Link>}><List>
          {tasks.map((t) => <TickRow key={t.id} title={t.title} sub={d.papers.find((p) => p.id === t.paperId)?.title} on={t.done} onOpen={() => open(<TaskForm x={t} />)} onTick={() => act(t.done ? "Task reopened" : "Task done", (w) => w.patch("tasks", t.id, { done: !t.done }))} />)}
          {!tasks.length && <div className="row m">No tasks today.</div>}
          {late.length > 0 && <button className="row" onClick={() => open(<Late />)}><span className="g"><h3>{late.length} unfinished from before</h3><small>Choose what to move to today</small></span><Icon n="go" /></button>}
        </List></Section>
        {(missed.length > 0 || due || blocked) && <Section title="Worth a look"><List>
          {missed.map((g) => <button key={g.id} className="row" onClick={() => go(`group-${g.id}`)}><Ic n="meeting" /><span className="g"><h3>{g.name} meeting has passed</h3><small>Finish it or change the date</small></span><Icon n="go" /></button>)}
          {blocked && <button className="row" onClick={() => go("reminders")}><Ic n="bell" /><span className="g"><h3>Reminders are blocked</h3><small>Allow notifications so UpGrade can remind you</small></span><Icon n="go" /></button>}
          {due && <button className="row" onClick={() => go("backup")}><Ic n="save" /><span className="g"><h3>Time for a backup</h3><small>Your data is only on this device</small></span><Icon n="go" /></button>}
        </List></Section>}
        <Section title="Coming up" right={<Link onClick={() => go("upcoming")}>See all</Link>}>{soon.length ? <List>{soon.slice(0, 5).map((e) => <EventRow key={e.id} e={e} />)}</List> : <Empty>Nothing in the next 7 days.</Empty>}</Section>
      </div>
    </div>
  </>;
}
/** Unfinished tasks never move by themselves; this is where they are moved by hand. */
function Late() {
  const { d, today, act, close } = useApp(), l = d.tasks.filter((t) => !t.done && t.date < today);
  return <div className="stack"><h2 id="dt">Unfinished tasks</h2>{l.map((t) => <div className="h" key={t.id}><div><h3>{t.title}</h3><Rel date={t.date} alert /></div><button className="btn q" onClick={() => act("Moved to today", (w) => w.patch("tasks", t.id, { date: today }))}>Move to today</button></div>)}{!l.length && <p className="m">All moved.</p>}<button className="btn" onClick={close}>Done</button></div>;
}
export function Upcoming() {
  const { d, s, today, open } = useApp(), l = d.events.filter((e) => !e.done && e.date >= today && eventShown(e, d, s.hidden)).sort(byTime), tasks = d.tasks.filter((t) => !t.done && t.date > today).sort((a, b) => a.date.localeCompare(b.date)), weeks = weeksAhead(d, today, s.hidden), most = Math.max(...weeks.map((w) => w.total));
  return <><Head title="Coming up" back="today" right={<Link onClick={() => open(<MeetingForm />)}>Add meeting</Link>} /><div className="col split">
    <Section title="Meetings, exams and deadlines">{l.length ? <List>{l.map((e) => <EventRow key={e.id} e={e} />)}</List> : <Empty>Nothing planned.</Empty>}</Section>
    <div className="col">{most > 0 && <Section title="Weeks ahead"><List>{weeks.map((w) => <div className="row" key={w.name}><span className="g"><h3>{w.name}</h3><Bar v={(w.total / most) * 100} /><small>{w.text}</small></span><b className={w.total ? "" : "m"}>{w.total}</b></div>)}</List></Section>}
    <Section title="Later tasks" right={<Link onClick={() => open(<TaskForm />)}>Add</Link>}>{tasks.length ? <List>{tasks.map((t) => <button key={t.id} className="row" onClick={() => open(<TaskForm x={t} />)}><Tile date={t.date} /><h3 className="g">{t.title}</h3><Rel date={t.date} /></button>)}</List> : <Empty>No tasks after today.</Empty>}</Section></div></div></>;
}
export const EventList = ({ kind, none }: { kind: "exam" | "duty" | "assignment"; none: string }) => {
  const { d, today } = useApp(), all = d.events.filter((e) => e.kind === kind).sort(byTime);
  const old = (e: Row<"events">) => (kind === "assignment" ? e.done : e.date < today), ahead = all.filter((e) => !old(e)), past = all.filter(old).reverse();
  return <>{ahead.length ? <List>{ahead.map((e) => <EventRow key={e.id} e={e} plain />)}</List> : <Empty>{none}</Empty>}{past.length > 0 && <details><summary>{kind === "assignment" ? "Done" : "Past"} ({past.length})</summary><List>{past.map((e) => <EventRow key={e.id} e={e} plain />)}</List></details>}</>;
};
