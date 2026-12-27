import { useState, type ReactNode } from "react";
import { addDays, dayLabel } from "./dates";
import { saveFile } from "./device";
import type { Row } from "./model";
import { compareRuns, docPage, docText, groupReport, guessMeasure, latexTable, semesterReview, wordTable, type Doc } from "./tables";
import { Empty, Head, List, Section, Title, useApp } from "./ui";

const fileName = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "UpGrade";
function useShare(doc: Doc) {
  const { toast } = useApp();
  return {
    copy: async () => { try { await navigator.clipboard.writeText(docText(doc)); toast("Copied"); } catch { toast("Copying isn’t allowed here. Save the page instead."); } },
    save: async () => { try { await saveFile(`${fileName(doc.title)}.html`, docPage(doc), "text/html"); } catch { toast("The file could not be saved. Please try again."); } },
  };
}
const Parts = ({ doc }: { doc: Doc }) => <>{doc.parts.map((p) => <Section title={p.title} key={p.title}>{p.rows.length ? <List>{p.rows.map(([a, b], i) => <div className="row" key={i}><span className="g pre">{a}</span>{b && <span className="m end">{b}</span>}</div>)}</List> : <Empty>{p.none ?? "Nothing"}</Empty>}</Section>)}</>;
const Range = ({ from, to, set }: { from: string; to: string; set: (from: string, to: string) => void }) => <div className="two"><label className="f" htmlFor="from">From<input id="from" type="date" value={from} max={to} onChange={(e) => e.target.value && set(e.target.value, to)} /></label><label className="f" htmlFor="to">To<input id="to" type="date" value={to} min={from} onChange={(e) => e.target.value && set(from, e.target.value)} /></label></div>;

export function GroupReport({ g }: { g: Row<"groups"> }) {
  const { d, today, close } = useApp(), first = [...d.logs.filter((l) => l.owner === g.id).map((l) => l.date), ...d.history.filter((h) => h.owner === g.id).map((h) => h.date), today].sort()[0];
  const [[from, to], set] = useState([first, today]), doc = groupReport(d, g, from, to), { copy, save } = useShare(doc);
  return <div className="stack" style={{ gap: 16 }}><Title>Report for {g.name}</Title><Range from={from} to={to} set={(a, b) => set([a, b])} /><Parts doc={doc} /><p className="m">Tasks finished before UpGrade 1.3 are only in the meeting notes. Emails are never included.</p>
    <div className="acts2 stack"><div className="two"><button className="btn q" onClick={copy}>Copy text</button><button className="btn" onClick={save}>Save page</button></div><button className="btn q" onClick={close}>Close</button></div></div>;
}
export function Review() {
  const { d, s, today, shown } = useApp(), names = [...new Set(d.courses.slice().sort((a, b) => +a.finished - +b.finished).map((c) => c.semester))];
  const begin = d.dates.filter((x) => x.date <= today && /begin|start/i.test(x.title)).map((x) => x.date).sort().pop() ?? [s.started, addDays(today, -120)].sort()[0];
  const [name, setName] = useState(names[0] ?? ""), [[from, to], set] = useState([begin, today]), doc = semesterReview(d, name, from, to, today, shown), { copy, save } = useShare(doc);
  return <><Head title="Semester review" sub={doc.sub} back="more" /><div className="col split"><div className="col"><div className="card stack">{names.length > 0 && shown("grades") && <label className="f" htmlFor="sem">Semester<select id="sem" value={name} onChange={(e) => setName(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>}<Range from={from} to={to} set={(a, b) => set([a, b])} /><div className="two"><button className="btn q" onClick={copy}>Copy text</button><button className="btn" onClick={save}>Save page</button></div></div>
    <Parts doc={{ ...doc, parts: doc.parts.slice(0, -1) }} /></div><div className="col"><Parts doc={{ ...doc, parts: doc.parts.slice(-1) }} /></div></div></>;
}

const useRuns = () => { const { d } = useApp(); return d.experiments.slice().sort((a, b) => a.date.localeCompare(b.date)); };
type Copy = { latex: string; word: { html: string; text: string } };
/** A table to paste into LaTeX or Word. `children` are extra choices above it. */
export function TableSheet({ title, table, note, children }: { title: string; table: Copy; note: string; children?: ReactNode }) {
  const { close, toast } = useApp(), [kind, setKind] = useState("latex"), { latex, word } = table;
  const copy = async () => {
    try {
      if (kind === "word" && typeof ClipboardItem !== "undefined") {
        try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([word.html], { type: "text/html" }), "text/plain": new Blob([word.text], { type: "text/plain" }) })]); }
        catch { await navigator.clipboard.writeText(word.text); }
      } else await navigator.clipboard.writeText(kind === "word" ? word.text : latex);
      close(); toast("Table copied");
    } catch { toast("Copying isn’t allowed here. Press and hold the text instead."); }
  };
  return <div className="stack" style={{ gap: 14 }}><Title>{title}</Title>
    <div className={children ? "two" : ""}><label className="f" htmlFor="kind">For<select id="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="latex">LaTeX</option><option value="word">Word or Docs</option></select></label>{children}</div>
    {kind === "latex" ? <pre id="tex">{latex}</pre> : <div className="sheet" dangerouslySetInnerHTML={{ __html: word.html }} />}
    <p className="m">{note}</p><div className="two acts2"><button className="btn q" onClick={close}>Close</button><button className="btn" onClick={copy}>Copy table</button></div></div>;
}
/** The experiment log as a table to paste into the thesis. */
export function RunTable() {
  const runs = useRuns(), [measure, setMeasure] = useState(() => guessMeasure(runs.slice().reverse())), [best, setBest] = useState("high"), low = best === "low";
  return <TableSheet title="Table for your thesis" table={{ latex: latexTable(runs, measure || "Score", low), word: wordTable(runs, measure || "Score", low) }} note={`${runs.length} runs, oldest first. The best one is in bold.`}>
    <label className="f" htmlFor="best">Best score is the<select id="best" value={best} onChange={(e) => setBest(e.target.value)}><option value="high">Highest</option><option value="low">Lowest</option></select></label>
    <label className="f" htmlFor="measure" style={{ gridColumn: "1 / -1" }}>What the score measures<input id="measure" autoComplete="off" maxLength={60} value={measure} onChange={(e) => setMeasure(e.target.value)} /></label></TableSheet>;
}
/** What changed between two runs, and what it did to the score. */
export function CompareRuns() {
  const { today, close } = useApp(), runs = useRuns(), [ids, setIds] = useState([runs[runs.length - 2].id, runs[runs.length - 1].id]), [a, b] = ids.map((id) => runs.find((r) => r.id === id) ?? runs[0]), c = compareRuns(a, b);
  const pick = (k: 0 | 1, label: string) => <label className="f" htmlFor={`run-${k}`}>{label}<select id={`run-${k}`} value={ids[k]} onChange={(e) => setIds(k ? [ids[0], e.target.value] : [e.target.value, ids[1]])}>{runs.map((r) => <option key={r.id} value={r.id}>{r.title}, {dayLabel(r.date, today)}</option>)}</select></label>;
  const gap = a.score !== undefined && b.score !== undefined ? Number((b.score - a.score).toFixed(3)) : null, rows: [string, string][] = [...c.changed.map(([x, y]): [string, string] => [x, y]), ...c.onlyA.map((x): [string, string] => [x, "not set"]), ...c.onlyB.map((x): [string, string] => ["not set", x])];
  return <div className="stack" style={{ gap: 14 }}><Title>Compare two runs</Title>{pick(0, "First")}{pick(1, "Second")}
    <div className="card" style={{ boxShadow: "none" }}><p className="m">Score</p><p className="big">{a.score ?? "–"} to {b.score ?? "–"}</p>{gap !== null && <p className="m">{gap === 0 ? "No change" : `${Math.abs(gap)} ${gap > 0 ? "higher" : "lower"}`}</p>}</div>
    <Section title="What changed">{rows.length ? <List>{rows.map(([x, y], i) => <div className="row" key={i}><span className="g">{x}</span><span aria-label="became">→</span><span className="g">{y}</span></div>)}</List> : <Empty>{a.settings || b.settings ? "The settings are the same." : "Neither run has settings written down."}</Empty>}</Section>
    {c.same.length > 0 && <p className="m">The same in both: {c.same.join(", ")}.</p>}{rows.length > 1 && gap !== null && gap !== 0 && <p className="m">More than one thing changed, so you can’t tell which one moved the score.</p>}
    <div className="acts2"><button className="btn wide" onClick={close}>Close</button></div></div>;
}
