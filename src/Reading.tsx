import { useMemo, useState } from "react";
import { Form } from "./forms";
import type { Row } from "./model";
import { cite, readBib, readingTable } from "./cite";
import { TableSheet } from "./Reports";
import { useResearchTabs } from "./Research";
import { uid } from "./store";
import { fold } from "./find";
import { AddButton, Empty, Head, Icon, Link, List, Section, Tabs, Tick, Title, go, useApp } from "./ui";

type Reading = Row<"readings">;
const useProjects = (): [string, string][] => { const { d, shown } = useApp(); return [...(shown("papers") ? d.papers.map((p) => [p.id, p.title] as [string, string]) : []), ...(shown("thesis") ? [["thesis", "Thesis"] as [string, string]] : [])]; };
const web = (url: string) => /^https?:\/\//i.test(url);
export const ReadingForm = ({ x, paperId = "" }: { x?: Reading; paperId?: string }) => {
  const { today } = useApp(), projects = useProjects(), at = x?.paperId ?? paperId;
  return <Form title={x ? "Paper to read" : "New paper to read"} fields={[
    { k: "title", label: "Title", required: true, value: x?.title }, { k: "note", label: "What did it find?", type: "area", value: x?.note },
    { k: "authors", label: "Authors, with commas between them", value: x?.authors }, { k: "year", label: "Year", half: true, value: x?.year },
    ...(projects.length ? [{ k: "paperId", label: "For", type: "select" as const, half: true, value: projects.some(([k]) => k === at) ? at : "", options: [["", "Nothing yet"], ...projects] as [string, string][] }] : []),
    { k: "url", label: "Web address", value: x?.url },
  ]} check={(v) => (!v.url || web(v.url) ? undefined : "The address should start with https://")}
    save={(w, v) => w.put("readings", { id: x?.id ?? uid(), title: v.title, authors: v.authors, year: v.year, url: v.url, paperId: v.paperId || (projects.some(([k]) => k === at) ? "" : at), read: x?.read ?? false, readOn: x?.readOn ?? "", note: v.note, added: x?.added ?? today })}
    remove={x && { label: "Delete from the list", run: (w) => w.del("readings", x.id) }} />;
};
/** Several papers at once, from the text that Google Scholar or Zotero gives. */
function FromBib({ paperId }: { paperId: string }) {
  const { d, today, act, close } = useApp(), projects = useProjects(), [text, setText] = useState(""), [to, setTo] = useState(paperId), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const { fresh, old } = useMemo(() => { const seen = new Set(d.readings.map((r) => fold(r.title))), all = readBib(text), fresh = all.filter((b) => { const k = fold(b.title); return !seen.has(k) && !!seen.add(k); }); return { fresh, old: all.length - fresh.length }; }, [text, d.readings]);
  const save = async () => {
    if (!fresh.length) return setError(old ? "These papers are already in your list." : "No paper found. Paste the BibTeX text, which starts with @.");
    if (busy) return;
    setBusy(true);
    const ok = await act(fresh.length === 1 ? "Paper added" : `${fresh.length} papers added`, async (w) => { await Promise.all(fresh.map((b) => w.put("readings", { id: uid(), ...b, paperId: to, read: false, readOn: "", note: "", added: today }))); });
    setBusy(false); if (ok) close();
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(); }}><Title>Add from BibTeX</Title><p className="m">In Google Scholar, tap Cite, then BibTeX, and copy the text. Zotero can export a whole list.</p>
    <label className="f" htmlFor="bib">Paste it here<textarea id="bib" rows={5} spellCheck={false} autoCapitalize="none" value={text} onChange={(e) => { setError(""); setText(e.target.value); }} /></label>
    {projects.length > 0 && <label className="f" htmlFor="to">For<select id="to" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Nothing yet</option>{projects.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
    {fresh.length > 0 && <List>{fresh.slice(0, 20).map((b, i) => <div className="row" key={i}><span className="g"><h3>{b.title}</h3><small>{cite(b)}</small></span></div>)}{fresh.length > 20 && <div className="row m">And {fresh.length - 20} more</div>}</List>}
    {old > 0 && fresh.length > 0 && <p className="m">{old} already in your list, so {old === 1 ? "it is" : "they are"} left out.</p>}
    {error && <p className="err" role="alert">{error}</p>}
    <div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn" disabled={busy}>{fresh.length ? `Add ${fresh.length}` : "Add"}</button></div></form>;
}
const readFor = (l: Reading[], of: string) => l.filter((r) => r.read && (!of || r.paperId === of)).sort((a, b) => b.readOn.localeCompare(a.readOn) || a.title.localeCompare(b.title));
function ReadTable({ of }: { of: string }) {
  const { d } = useApp(), l = readFor(d.readings, of);
  return <TableSheet title="Table of what you read" table={readingTable(l)} note={`${l.length} paper${l.length === 1 ? "" : "s"}, for the related work part. Check the author names before you submit.`} />;
}
export function ReadingList({ of = "" }: { of?: string }) {
  const { d, open, act, today } = useApp(), tabs = useResearchTabs(), projects = useProjects(), used = projects.filter(([k]) => k === of || d.readings.some((r) => r.paperId === k)), at = projects.some(([k]) => k === of) ? of : "";
  const l = d.readings.filter((r) => !at || r.paperId === at).sort((a, b) => a.added.localeCompare(b.added) || a.title.localeCompare(b.title)), todo = l.filter((r) => !r.read), read = readFor(d.readings, at);
  const flip = (r: Reading) => act(r.read ? "Moved back to the list" : "Marked as read", (w) => w.patch("readings", r.id, { read: !r.read, readOn: r.read ? "" : today }));
  const row = (r: Reading) => <div className="row ends" key={r.id}><Tick on={r.read} label={r.title} onChange={() => flip(r)} /><button className="g t" onClick={() => open(<ReadingForm x={r} />)}><h3>{r.title}</h3><small>{[cite(r), !at && projects.find(([k]) => k === r.paperId)?.[1]].filter(Boolean).join(". ")}</small>{r.note ? <p className="pre">{r.note}</p> : r.read && <span className="add-note">Write what it found</span>}</button>{web(r.url) && <a className="open" href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${r.title}`}><Icon n="out" /></a>}</div>;
  return <><Head title="Research" /><Tabs items={tabs} current="reading" />
    {(used.length > 1 || at) && <label className="f" htmlFor="for" style={{ marginBottom: 16 }}>Show papers for<select id="for" value={at} onChange={(e) => go(e.target.value ? `reading-${e.target.value}` : "reading")}><option value="">Everything</option>{used.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
    <div className="col split"><div><Section title="To read" right={todo.length > 0 && <span className="m">{todo.length}</span>}>{todo.length ? <List>{todo.map(row)}</List> : <Empty>{read.length ? "You have read everything here." : "Keep the papers you want to read here. After reading one, write down what it found. That becomes the related work part of your thesis."}</Empty>}</Section>
      <AddButton onClick={() => open(<ReadingForm paperId={at} />)}>Add paper to read</AddButton><p className="addlist"><button className="btn q wide" onClick={() => open(<FromBib paperId={at} />)}><Icon n="save" />Add from BibTeX</button></p></div>
      {read.length > 0 && <Section title="Read" right={<Link onClick={() => open(<ReadTable of={at} />)}>Make a table</Link>}><List>{read.map(row)}</List></Section>}</div></>;
}
/** One row on a paper's or the thesis's page that leads to its reading. */
export const ReadingLink = ({ of }: { of: string }) => {
  const { d, shown, open } = useApp(), l = d.readings.filter((r) => r.paperId === of), n = l.filter((r) => !r.read).length;
  if (!shown("reading")) return null;
  return <Section title="Reading" right={<Link onClick={() => open(<ReadingForm paperId={of} />)}>Add</Link>}>{l.length ? <List><button className="row" onClick={() => go(`reading-${of}`)}><span className="g"><h3>{n ? `${n} paper${n === 1 ? "" : "s"} to read` : "Everything read"}</h3><small>{l.length - n} read so far</small></span><Icon n="go" /></button></List> : <Empty>Papers to read for this go here.</Empty>}</Section>;
};
