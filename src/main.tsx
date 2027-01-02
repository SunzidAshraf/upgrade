import "@fontsource-variable/figtree/index.css";
import "./style.css";
import { lazy, Suspense, Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { iso } from "./dates";
import { reminders } from "./logic";
import type { Settings } from "./model";
import { copies, allowReminders, barStyle, installed, isApp, isAndroid, isIos, onBack, setReminders } from "./device";
import { Store, getMode, setMode, useData, type Mode, type Writer } from "./store";
import { AddSheet } from "./forms";
import { Ctx, openSearch, Icon, go, Empty, Head, type App, Logo } from "./ui";
import { COLOURS, logoFile, shades, type Accent } from "./theme";
import { Today, Upcoming } from "./Today";
import { Group, Groups, Paper, Papers, Thesis, useResearchTabs } from "./Research";
import { Assignments, Course, Exams, Grades, Week, useStudyTabs } from "./Studies";
import { Planner } from "./Planner";
import { Degree } from "./Degree";
import { ReadingList } from "./Reading";
import { Search } from "./Search";
import { Review } from "./Reports";
import { checkUpdate, onUpdate, runUpdate, updateState, updateText } from "./update";
import { APK, Updates, BackupPage, Calendar, Install, Look, More, Reminders, Sections, Tuition, leaveDemo } from "./More";

import { Privacy } from "./Privacy";
import { Snapshots } from "./Recovery";
import { Workspace } from "./Workspace";
const Tools=lazy(()=>import("./Tools"));
const PAGES: Record<string, () => ReactNode> = { updates: Updates, tools:()=> <Suspense fallback={<p>Opening study tools…</p>}><Tools/></Suspense>, workspace: Workspace, today: Today, upcoming: Upcoming, papers: Papers, groups: Groups, thesis: Thesis, reading: () => <ReadingList />, search: Search, degree: Degree, week: Week, assignments: Assignments, exams: Exams, grades: Grades, more: More, tuition: Tuition, calendar: Calendar, planner: Planner, review: Review, sections: Sections, look: Look, reminders: Reminders, backup: BackupPage, install: Install };
const tabOf = (r: string) => (/^(papers?|groups?|thesis|research|reading)(-|$)/.test(r) ? "research" : /^(week|assignments|exams|grades|course|studies)(-|$)/.test(r) ? "studies" : r === "today" || r === "upcoming" ? "today" : r === "search" ? "" : "more");
const clockNow = () => { const d = new Date(); return { today: iso(d), now: d.getHours() * 60 + d.getMinutes() }; };

const LAST = "upgrade-accent";
/** Colours everything, also the logo in the browser tab. The last colour is remembered so the opening screen has it too. */
function paint(accent: Accent, dark: boolean) {
  const r = document.documentElement, { acc, ink } = COLOURS[accent];
  for (const [k, v] of Object.entries({ "--acc": acc, "--accink": dark ? ink : acc, ...shades(acc) })) r.style.setProperty(k, v);
  document.querySelector('link[rel="icon"]')?.setAttribute("href", `data:image/svg+xml,${encodeURIComponent(logoFile(acc, 64, { fill: 0.94, simple: true }))}`);
}
const lastAccent = (): Accent => { try { const a = localStorage.getItem(LAST) as Accent; return a in COLOURS ? a : "blue"; } catch { return "blue"; } };
paint(lastAccent(), matchMedia("(prefers-color-scheme: dark)").matches);
function useLook(s?: Pick<Settings, "theme" | "accent">) {
  useEffect(() => {
    if (!s) return;
    const r = document.documentElement, m = matchMedia("(prefers-color-scheme: dark)");
    try { localStorage.setItem(LAST, s.accent); } catch { /* private window */ }
    const f = () => { const dark = s.theme === "dark" || (s.theme === "system" && m.matches); r.dataset.theme = dark ? "dark" : "light"; paint(s.accent, dark); document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121314" : "#f6f6f4"); void barStyle(dark); };
    f(); m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [s?.theme, s?.accent]);
}
function Screen({ route }: { route: string }) {
  const research = useResearchTabs(), study = useStudyTabs(), m = route.match(/^(paper|group|course|reading)-(.+)$/);
  const r = route === "research" ? research[0]?.[0] : route === "studies" ? study[0]?.[0] : route;
  if (m?.[1] === "reading") return <ReadingList of={m[2]} />;
  if (m) return m[1] === "paper" ? <Paper id={m[2]} /> : m[1] === "group" ? <Group id={m[2]} /> : <Course id={m[2]} />;
  if (!r) return <><Head title={route === "research" ? "Research" : "Studies"} /><Empty>Everything here is hidden. Turn sections back on in More.</Empty></>;
  const P = PAGES[r] ?? Today;
  return <P />;
}
/** Android only: a slim bar above the page, so it never covers anything. */
function UpdateBar() {
  const u = useSyncExternalStore(onUpdate, updateState);
  if (!u.version) return null;
  const busy = u.step === "loading" || u.step === "installing";
  return <div className="demo" style={{ minHeight: 48 }} role="status"><span>{busy ? updateText(u) : `UpGrade ${u.version} is ready`}</span>{!busy && <button className="link" onClick={() => void runUpdate()}>{u.step === "ready" ? "Update" : u.step === "waiting" ? "Install" : "Try again"}</button>}</div>;
}
function Journal({ store }: { store: Store }) {
  const [route, setRoute] = useState(() => location.hash.slice(1) || "today"), [time, setTime] = useState(clockNow);
  const d=useData(store,route==="today"||route==="more"),s=d?.settings[0];
  const [sheet, setSheet] = useState<ReactNode>(null), [note, setNote] = useState<{ text: string; undo?: () => Promise<unknown> } | null>(null);
  const dlg = useRef<HTMLDialogElement>(null), timer = useRef(0), openRef = useRef(false);
  openRef.current = sheet !== null;
  useLook(s);
  const close = useCallback(() => setSheet(null), []);
  const say = useCallback((text: string, undo?: () => Promise<unknown>) => { clearTimeout(timer.current); setNote(text ? { text, undo } : null); if (text) timer.current = window.setTimeout(() => setNote(null), 6000); }, []);
  const act = useCallback(async (label: string, fn: (w: Writer) => Promise<void> | void) => {
    try { say(label, await store.change(fn)); return true; } catch (e) { console.error(e); say("That could not be saved. Please try again."); return false; }
  }, [store, say]);
  useEffect(() => {
    const h = () => { setRoute(location.hash.slice(1) || "today"); setSheet(null); }, t = () => setTime((o) => { const n = clockNow(); return n.now === o.now && n.today === o.today ? o : n; });
    addEventListener("hashchange", h); document.addEventListener("visibilitychange", t); const i = setInterval(()=>{if(!document.hidden)t()}, 5000);
    void onBack(() => { if (openRef.current) { setSheet(null); return true; } return false; });
    return () => { removeEventListener("hashchange", h); document.removeEventListener("visibilitychange", t); clearInterval(i); };
  }, []);
  // On a keyboard, / or Ctrl+K opens the search.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input,textarea,select");
      if (openRef.current || !((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)))) return;
      e.preventDefault(); openSearch();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [route]);
  // iPhones slide the keyboard over the page, so tell the form how much room is left.
  useEffect(() => {
    const v = window.visualViewport, r = document.documentElement.style;
    if (!v) return;
    const f = () => { if (v.scale > 1.01) return; r.setProperty("--kb", `${Math.max(0, innerHeight - v.height - v.offsetTop)}px`); r.setProperty("--vv", `${v.height}px`); };
    f(); v.addEventListener("resize", f); v.addEventListener("scroll", f);
    return () => { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); };
  }, []);
  useEffect(() => { const el = dlg.current; if (!el) return; if (sheet && !el.open) el.showModal(); if (!sheet && el.open) el.close(); }, [sheet]);
  useEffect(() => { if (!d || store.mode === "demo") return; const f = () => void setReminders(reminders(d, new Date()), COLOURS[d.settings[0]?.accent ?? "blue"].acc); f(); addEventListener("upgrade-reminders", f); return () => removeEventListener("upgrade-reminders", f); }, [d, time.today, store]);
  const app = useMemo<App | null>(() => (d && s ? { store, d, s, ...time, shown: (k) => !s.hidden.includes(k), act, open: setSheet, close, toast: say } : null), [store, d, s, time, act, close, say]);
  if (!app) return <Boot />;
  const tab = tabOf(route), item = (k: "today" | "research" | "studies" | "more", t: string) => <button onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><Icon n={k} />{t}</button>;
  return <Ctx.Provider value={app}><Snapshots/>
    <main><UpdateBar />{store.mode === "demo" && <div className="demo"><span>Demo with made-up data</span><button className="link" onClick={leaveDemo}>Leave</button></div>}<div className="in" key={route}><Screen route={route} /></div></main>
    <nav aria-label="Main"><div className="brand"><Logo simple />UpGrade</div>{item("today", "Today")}{item("research", "Research")}<button className="add" onClick={() => setSheet(<AddSheet key="add" />)} aria-label="Add"><Icon n="plus" /><span>Add</span></button>{item("studies", "Studies")}{item("more", "More")}</nav>
    <dialog ref={dlg} aria-labelledby="dt" onClose={close} onClick={(e) => { if (e.target === dlg.current && !dlg.current.querySelector("form")) close(); }}>{sheet}</dialog>
    <div id="toast" role="status" hidden={!note}>{note && <><span>{note.text}</span>{note.undo ? <button onClick={async () => { const u = note.undo!; say(""); try { await u(); } catch { say("That could not be undone."); } }}>Undo</button> : <span />}</>}</div>
  </Ctx.Provider>;
}
const NoStorage = () => <div className="welcome"><h1>UpGrade can’t open its storage</h1><p>If this is a private window, open UpGrade in a normal one. Otherwise, free some space on the device and try again.</p><button className="btn" onClick={() => location.reload()}>Try again</button></div>;
/** Storage that never answers gets a way out. If it answers late, the app still opens. */
const Boot = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t); }, []);
  return slow ? <NoStorage /> : <Opening />;
};
const Opening = () => <div className="boot" role="img" aria-label="Opening UpGrade"><Logo /></div>;
const Welcome = ({ choose }: { choose: (m: Mode, hidden?: string[]) => void }) => {
  useLook({ theme: "system", accent: "blue" });
  const [who, setWho] = useState(false);
  return <div className="welcome"><Logo />{who
    ? <><h1>What do you study?</h1><p className="m">This only picks which sections you see first. You can change it any time in More.</p><button className="btn" onClick={() => choose("personal")}>Master’s or research</button><button className="btn" onClick={() => choose("personal", ["groups", "duties"])}>Undergraduate</button><button className="link" onClick={() => setWho(false)}>Back</button></>
    : <><h1>UpGrade</h1><p>Your classes, research, exams and tuition in one place. It works offline, needs no account, and your data stays on this device.</p><button className="btn" onClick={() => setWho(true)}>Start</button><button className="btn q" onClick={() => choose("demo")}>Try it with made-up data</button>{!isApp && !installed && isIos && <p className="note"><b>On iPhone and iPad, add UpGrade to your Home Screen first.</b> Tap Share, then Add to Home Screen, and open it from there. Safari can erase the data of sites you haven’t opened for a week.</p>}{!isApp && !installed && isAndroid && <p className="note">Want reminders? <a href={APK}>Get the Android app</a>, because a web page can’t remind you while it is closed.</p>}</>}</div>;
};
function Root() {
  const [mode, set] = useState(getMode), [ready, setReady] = useState<Store | null>(null), [failed, setFailed] = useState(false), hidden = useRef<string[]>([]);
  useEffect(() => { if (!mode) return; const s = new Store(mode, mode === "personal" ? copies : undefined); s.start(hidden.current).then(() => { setReady(s); if (mode === "personal") void navigator.storage?.persist?.(); }, (e) => { console.error(e); setFailed(true); }); }, [mode]);
  if (failed) return <NoStorage />;
  if (!mode) return <Welcome choose={(m, h = []) => { hidden.current = h; setMode(m); set(m); if (m === "personal" && isApp) void allowReminders().then((ok) => ok && dispatchEvent(new Event("upgrade-reminders"))); }} />;
  return ready ? mode==="personal"?<Privacy><Journal store={ready}/></Privacy>:<Journal store={ready} /> : <Boot />;
}
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <div className="welcome"><h1>Something went wrong</h1><p>Your data is still saved on this device.</p><button className="btn" onClick={() => { location.hash = "today"; location.reload(); }}>Open again</button></div> : this.props.children; }
}
createRoot(document.getElementById("root")!).render(<Guard><Root /></Guard>);

if (isApp) {
  const look = () => { if (!document.hidden) void checkUpdate(); };
  document.addEventListener("visibilitychange", look); look();
}
if (import.meta.env.PROD && import.meta.env.MODE !== "android" && "serviceWorker" in navigator)
  addEventListener("load", async () => {
    try {
      const r = await navigator.serviceWorker.register("./sw.js"), offer = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) { const b = document.getElementById("update")!; b.hidden = false; b.onclick = () => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); w.postMessage({ type: "SKIP_WAITING" }); }; } };
      offer(r.waiting);
      r.addEventListener("updatefound", () => { const w = r.installing; w?.addEventListener("statechange", () => { if (w.state === "installed") offer(w); }); });
    } catch (e) { console.error("Offline copy not ready", e); }
  });
