import { createContext, useContext, type ReactNode } from "react";
import { clock, monthShort, parse, relative, daysBetween } from "./dates";
import type { Data, Row, Settings } from "./model";
import type { Store, Writer } from "./store";
import { LOGO_BOX, logoArt } from "./theme";

const PATHS = {
  today: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4", research: "M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.4 2h12.2a1.5 1.5 0 0 0 1.4-2L14 9V3M7.5 15h9",
  studies: "M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14", more: "M4 7h16M4 12h16M4 17h16", plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5", back: "M15 5l-7 7 7 7", go: "M9 5l7 7-7 7", task: "M4 4h16v16H4zM8 12l3 3 5-6",
  meeting: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.500c2 .8 3.5 2.8 3.5 5.5",
  exam: "M6 3h9l4 4v14H6zM9 12h7M9 16h5", duty: "M4 4h16v16H4zM8 12l3 3 5-6", assignment: "M4 20l1-4L16 5l3 3L8 19zM13 8l3 3",
  eye: "M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", save: "M12 4v11M7.5 11l4.5 4.5 4.500-4.500M4 20h16",
  paint: "M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2-.8-1.600.3-3 2-3H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10zM7.500 11h0M11 7.500h0M15.500 8.500h0",
  phone: "M7 3h10v18H7zM11 18h2",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.200 16.200L20.500 20.500", close: "M6.500 6.500l11 11M17.500 6.500l-11 11", out: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  degree: "M12 4.500L1.500 9.500l10.500 5 10.500-5zM6 12v4.500c3.500 2.600 8.500 2.600 12 0V12M22.500 9.500v6",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4", logo: "M1.4 12.3C1.4 19.8 10.8 20.8 16.6 16.1C19.7 13.6 21.0 9.9 21.1 4.1M19.0 6.7L21.1 3.6L23.0 6.8",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ n }: { n: IconName }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>;

/** The logo on its white tile, in the current theme colour. */
export const Logo = ({ simple }: { simple?: boolean }) => <span className="logo" aria-hidden="true"><svg viewBox={LOGO_BOX} dangerouslySetInnerHTML={{ __html: logoArt(simple) }} /></span>;

export type App = {
  store: Store; d: Data; s: Settings; today: string; now: number;
  shown: (section: string) => boolean;
  act: (label: string, fn: (w: Writer) => Promise<void> | void) => Promise<boolean>;
  open: (sheet: ReactNode) => void; close: () => void; toast: (text: string) => void;
};
export const Ctx = createContext<App>(null!);
export const useApp = () => useContext(Ctx);
export const go = (route: string) => { location.hash = route; };

/** Where the back arrow of the search page leads. */
let from = "today";
export const searchFrom = () => from;
export const openSearch = () => { const r = location.hash.slice(1) || "today"; if (r !== "search") from = r; go("search"); };

export const Head = ({ title, sub, back, right }: { title: string; sub?: string; back?: string; right?: ReactNode }) => (
  <header className={`top ${back ? "d" : ""}`}>
    {back && <button className="back" onClick={() => go(back)} aria-label="Back"><Icon n="back" /></button>}
    <div><h1>{title}</h1>{sub && <p className="m">{sub}</p>}</div>{right}{!back && <button className="back find" onClick={openSearch} aria-label="Search"><Icon n="search" /></button>}
  </header>
);
export const Tabs = ({ items, current }: { items: [string, string][]; current: string }) =>
  items.length < 2 ? null : <div className="seg">{items.map(([k, t]) => <button key={k} aria-pressed={k === current} onClick={() => go(k)}>{t}</button>)}</div>;
/** The heading of a panel. It takes the focus, so no keyboard or menu opens before you tap something. */
export const Title = ({ children }: { children: ReactNode }) => <h2 id="dt" tabIndex={-1} ref={(e) => { e?.setAttribute("autofocus", ""); }}>{children}</h2>;
export const Section = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <section className="sec"><div className="h"><h2>{title}</h2>{right}</div>{children}</section>
);
export const Link = ({ children, onClick, warn }: { children: ReactNode; onClick: () => void; warn?: boolean }) => <button type="button" className={`link ${warn ? "warn" : ""}`} onClick={onClick}>{children}</button>;
export const List = ({ children }: { children: ReactNode }) => <div className="card list">{children}</div>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="card m">{children}</div>;
export const Bar = ({ v }: { v: number }) => <div className="bar"><i style={{ width: `${Math.min(100, Math.max(0, v))}%` }} /></div>;
export const Tile = ({ date }: { date: string }) => <span className="tile"><b>{parse(date).getDate()}</b>{monthShort(date)}</span>;
export const Ic = ({ n }: { n: IconName }) => <span className="ic"><Icon n={n} /></span>;
export const Avatar = ({ name }: { name: string }) => <span className="av" aria-hidden="true">{(name.trim().split(/\s+/).pop()?.[0] ?? "?").toUpperCase()}</span>;
export const Rel = ({ date, alert }: { date: string; alert?: boolean }) => {
  const { today } = useApp(), g = daysBetween(today, date);
  return <span className={`rel ${(g >= 0 && g < 2) || (alert && g < 0) ? "soon" : ""}`}>{relative(date, today)}</span>;
};
export const Hero = ({ children, art }: { children: ReactNode; art?: boolean }) => <section className="next">{art && <Icon n="logo" />}{children}</section>;
export const MarkBar = ({ got, lost }: { got: number; lost: number }) => (
  <div className="mk"><i style={{ width: `${Math.min(100, got)}%` }} /><i style={{ width: `${Math.max(0, lost)}%` }} /></div>
);
export const Tick = ({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) => (
  <button className="ck" role="checkbox" aria-checked={on} aria-label={label} onClick={onChange}><span><Icon n="check" /></span></button>
);
/** A row with a checkbox; tapping the words opens it for editing. */
export const TickRow = ({ title, sub, on, onTick, onOpen, right }: { title: string; sub?: string; on: boolean; onTick: () => void; onOpen: () => void; right?: ReactNode }) => (
  <div className={`row ${on ? "done" : ""}`}><Tick on={on} label={title} onChange={onTick} /><button className="g t" onClick={onOpen}><h3>{title}</h3>{sub && <small>{sub}</small>}</button>{right}</div>
);
export const AddButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <p className="addlist"><button className="btn q wide" onClick={onClick}><Icon n="plus" />{children}</button></p>;
export const taka = (n: number) => `Tk ${Math.round(n).toLocaleString("en-US")}`;
/** `plain` leaves out the type where the page heading already says it. */
export const eventSub = (e: Row<"events">, plain = false) => `${plain ? "" : { meeting: "", exam: "My exam, ", duty: "Exam duty, ", assignment: "Due, " }[e.kind]}${clock(e.time)}`;
