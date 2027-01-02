import { ACCENTS, COLOURS } from "./theme";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dayInline, dayLabel, daysBetween } from "./dates";
import { calendarFile, classesEnd } from "./calendar";
import { bill, reminders } from "./logic";
import { SECTIONS, type Settings } from "./model";
import { BillForm, DateForm, PaymentForm } from "./forms";
import { allowReminders, canInstall, install, installed, isAndroid, isApp, isIos, remindersAllowed, saveFile, saveToPhone } from "./device";
import { PrivacySettings } from "./Privacy";
import { Bin, Encrypted, PickRecords } from "./Recovery";
import { readBackup, setMode } from "./store";
import { automaticDownloads, setAutomaticDownloads, checkUpdate, onUpdate, runUpdate, updateState, updateText } from "./update";
import { AddButton, Bar, Empty, Head, Ic, Icon, Link, List, Rel, Section, Tile, go, taka, useApp, type IconName, Logo } from "./ui";

const Nav = ({ to, icon, children, sub }: { to: string; icon: IconName; children: string; sub?: string }) => <button className="row" onClick={() => go(to)}><Ic n={icon} /><span className="g"><h3>{children}</h3>{sub && <small>{sub}</small>}</span><Icon n="go" /></button>;
const Switch = ({ on, label, change }: { on: boolean; label: string; change: () => void }) => <button className="row" role="switch" aria-checked={on} onClick={change}><span className="g">{label}</span><span className="sw" /></button>;
const useSet = () => { const { act } = useApp(); return (label: string, part: Partial<Settings>) => act(label, (w) => w.patch("settings", "main", part)); };

export function Updates() {
  const {toast}=useApp(), u=useSyncExternalStore(onUpdate,updateState);
  const [asking,ask]=useState(false), [auto,toggle]=useState(automaticDownloads);
  const [status,report]=useState(""), [waiting,ready]=useState<ServiceWorker>();
  const busy=asking||u.step==="loading"||u.step==="installing";
  async function check(){
    ask(true);
    try {
      if(isApp){
        const result=await checkUpdate(true);
        report(result==="failed"?"Could not check. Try again when online.":result==="new"?"Update available":"You have the latest version");
      }else{
        const reg=await navigator.serviceWorker?.getRegistration();
        if(!reg)return report("Offline updates are unavailable in this browser. Reload while online.");
        await reg.update();
        const next=reg.waiting||reg.installing;
        if(!next)return report("You have the latest version");
        const sync=()=>{
          if(next.state==="installed"){ready(next);report("Update ready");}
          else if(next.state==="redundant")report("Check again when online.");
          else report("Preparing update…");
        };
        next.addEventListener("statechange",sync);sync();
      }
    }catch{report("Could not check. Try again when online.");}
    finally{ask(false);}
  }
  return <><Head title="App updates" back="more"/><div className="stack thin">
    <section className="card stack">
      <p className="m">Installed version</p><h2>UpGrade {__VERSION__}</h2>
      <p role="status">{asking?"Checking…":u.version?updateText(u):status}</p>
      {u.step==="loading"&&<progress max={100} value={u.percent}/>}
      {isApp&&u.version&&<button className="btn" disabled={busy} onClick={()=>void runUpdate()}>{u.step==="waiting"?"Install now":u.step==="failed"?"Retry update":"Update now"}</button>}
      {waiting&&<button className="btn" onClick={()=>{
        navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload(),{once:true});
        waiting.postMessage({type:"SKIP_WAITING"});
      }}>Restart to update</button>}
      <button className="btn q" disabled={busy} onClick={()=>void check()}>Check for updates</button>
    </section>
    {isApp?<><List><Switch label="Download updates automatically" on={auto} change={()=>{
      try{setAutomaticDownloads(!auto);toggle(!auto);if(!auto)void check();}
      catch{toast("Could not save your preference");}
    }}/></List>
    <p className="m">UpGrade checks for releases when opened. Automatic downloads may use mobile data. Choose Install when ready. Android may ask for permission and close the app during installation. Reopen it afterward. Your records stay on this device.</p></>:<p className="m">Web updates are downloaded by your browser. Save your work before restarting.</p>}
  </div></>;
}
export function More() {
  const { d, s, today, shown, store } = useApp(), b = d.bills.slice().sort((x, y) => y.order - x.order)[0], t = b && bill(b, d.payments);
  return <><Head title="More" /><List><Nav to="tools" icon="today" sub="Focus, revision, performance and expenses">Study tools</Nav><Nav to="workspace" icon="studies" sub="Semesters, academic standing and research">Academic records</Nav></List><div className="col split"><div className="col">
    {shown("tuition") && (t ? <button className="card" onClick={() => go("tuition")}><div className="h"><h2>Tuition</h2><Icon n="go" /></div><p className="big" style={{ margin: "8px 0 2px" }}>{taka(t.left)}</p><p className="m">left to pay, {b.name}</p><div style={{ marginTop: 12 }}><Bar v={t.total ? (t.paid / t.total) * 100 : 0} /></div></button> : <List><Nav to="tuition" icon="save" sub="What you owe and what you have paid">Tuition</Nav></List>)}
    {(shown("calendar") || shown("degree") || shown("planner") || shown("review")) && <List>{shown("degree") && <Nav to="degree" icon="degree" sub="Your credits, what is left, and the CGPA you want">Degree plan</Nav>}{shown("planner") && <Nav to="planner" icon="today" sub="Classes that fit together, their cost and your CGPA">Plan a semester</Nav>}{shown("review") && <Nav to="review" icon="exam" sub="What you got done, on one page">Semester review</Nav>}{shown("calendar") && <Nav to="calendar" icon="bell">Academic calendar</Nav>}</List>}</div>
    <div className="col"><List><Nav to="sections" icon="eye">Show or hide sections</Nav><Nav to="look" icon="paint">Appearance</Nav>{!installed && <Nav to="install" icon="phone" sub="On your phone, tablet or computer">Install UpGrade</Nav>}<Nav to="reminders" icon="bell" sub={isApp ? undefined : "Or put everything in your calendar"}>Reminders</Nav><Nav to="backup" icon="save" sub={s.lastBackup ? `Last backup ${dayInline(s.lastBackup, today)}` : "No backup yet"}>Backup and restore</Nav><Nav to="updates" icon="save" sub={`Version ${__VERSION__}`}>App updates</Nav></List><PrivacySettings/>
      {store.mode === "demo" && <button className="btn q" onClick={leaveDemo}>Leave the demo</button>}</div></div>
    <p className="foot">UpGrade {__VERSION__}. Your data stays on this device.</p></>;
}
export const leaveDemo = () => { setMode(null); location.hash = ""; location.reload(); };
export function Tuition() {
  const { d, today, open } = useApp(), bills = d.bills.slice().sort((x, y) => y.order - x.order), [id, setId] = useState(""), b = bills.find((x) => x.id === id) ?? bills[0];
  if (!b) return <><Head title="Tuition" back="more" /><Empty>Add a semester with its credits and fees. UpGrade works out the total and what is left.</Empty><AddButton onClick={() => open(<BillForm />)}>Add semester</AddButton></>;
  const t = bill(b, d.payments), pays = d.payments.filter((p) => p.billId === b.id).sort((x, y) => y.date.localeCompare(x.date)), line = (label: string, v: string) => <div className="row"><span className="g">{label}</span><b>{v}</b></div>;
  return <><Head title="Tuition" sub={b.name} back="more" right={<Link onClick={() => open(<BillForm />)}>New semester</Link>} />
    {bills.length > 1 && <label className="f" htmlFor="term" style={{ marginBottom: 16 }}>Semester<select id="term" value={b.id} onChange={(e) => setId(e.target.value)}>{bills.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
    <div className="col split"><div className="col"><section className="card"><p className="m">Left to pay</p><p className="big">{taka(t.left)}</p><div style={{ margin: "14px 0 10px" }}><Bar v={t.total ? (t.paid / t.total) * 100 : 0} /></div><div className="h m"><span>Paid {taka(t.paid)}</span><span>Total {taka(t.total)}</span></div>{t.extra > 0 && <p className="m">You paid {taka(t.extra)} more than the total.</p>}</section>
      <Section title="Payments" right={<Link onClick={() => open(<PaymentForm billId={b.id} />)}>Add</Link>}>{pays.length ? <List>{pays.map((p) => <button className="row" key={p.id} onClick={() => open(<PaymentForm billId={b.id} x={p} />)}><Tile date={p.date} /><span className="g"><h3>{taka(p.amount)}</h3>{p.note && <small>{p.note}</small>}</span><span className="rel">{dayLabel(p.date, today)}</span></button>)}</List> : <Empty>No payments yet.</Empty>}</Section></div>
      <Section title="How it is worked out" right={<Link onClick={() => open(<BillForm x={b} />)}>Edit</Link>}><List>{line(`${b.credits} credits at ${taka(b.perCredit)}`, taka(b.credits * b.perCredit))}{b.waiver > 0 && line(`Waiver, ${b.waiver}%`, `−${taka(t.discount)}`)}{line("Semester fee", taka(b.semesterFee))}{b.other > 0 && line("Other fees", taka(b.other))}{line("Total", taka(t.total))}</List></Section></div></>;
}
import { Month,DateImport } from "./Month";
export function Calendar() {
  const { d, today, open } = useApp(), l = d.dates.slice().sort((a, b) => a.date.localeCompare(b.date));
  return <><Head title="Academic calendar" back="more" /><Month/><DateImport/>{l.length ? <List>{l.map((x) => <button className={`row ${x.date < today ? "past" : ""}`} key={x.id} onClick={() => open(<DateForm x={x} />)}><Tile date={x.date} /><h3 className="g">{x.title}</h3><Rel date={x.date} /></button>)}</List> : <Empty>Add the dates that matter from BRACU’s calendar, such as midterm week, holidays and the last day to pay.</Empty>}<AddButton onClick={() => open(<DateForm />)}>Add date</AddButton></>;
}
export function Sections() {
  const { s, act } = useApp();
  // Read the saved list inside the change, so two quick taps never overwrite each other.
  const flip = (k: string, title: string, hide: boolean) => act(hide ? `${title} hidden` : `${title} shown`, async (w) => {
    const now = (await w.all("settings"))[0].hidden.filter((x) => x !== k);
    await w.patch("settings", "main", { hidden: hide ? [...now, k] : now });
  });
  return <><Head title="Show or hide" sub="Hidden sections keep their data, but their reminders stop" back="more" /><div className="thin"><List>{SECTIONS.map(([k, t]) => { const on = !s.hidden.includes(k); return <Switch key={k} on={on} label={t} change={() => flip(k, t, on)} />; })}</List></div></>;
}
export const APK = "https://github.com/SunzidAshraf/upgrade/releases/latest/download/UpGrade.apk";
export function Install() {
  const [ready, setReady] = useState(canInstall);
  useEffect(() => { const f = () => setReady(canInstall()); addEventListener("upgrade-install", f); return () => removeEventListener("upgrade-install", f); }, []);
  const parts = {
    ios: <Section title="iPhone and iPad" key="ios"><div className="card stack"><ol className="steps-list"><li>Open this page in Safari.</li><li>Tap Share, then Add to Home Screen.</li><li>Open UpGrade from your Home Screen.</li></ol><p className="m">The Home Screen app starts empty, because it keeps its own data. If you have already added things here, save a backup and restore it there. Reminders are not available on iPhone and iPad.</p></div></Section>,
    android: <Section title="Android" key="android"><div className="card stack"><p>The Android app also reminds you about classes, meetings and exams.</p><a className="btn" href={APK}>Download for Android</a><p className="m">Open the file after it downloads. Android asks you to allow installing it once.</p></div></Section>,
    computer: <Section title="Computer" key="computer"><div className="card stack">{ready ? <button className="btn" onClick={() => void install().then(() => setReady(false))}>Install on this computer</button> : <p>In Chrome or Edge, use the install button in the address bar. In Safari on a Mac, choose File, then Add to Dock.</p>}</div></Section>,
  };
  const order: (keyof typeof parts)[] = isIos ? ["ios", "android", "computer"] : isAndroid ? ["android", "ios", "computer"] : ["computer", "ios", "android"];
  return <><Head title="Install UpGrade" back="more" /><div className="stack cards" style={{ gap: 20 }}>{order.map((k) => parts[k])}</div></>;
}
export function Look() {
  const { s } = useApp(), set = useSet();
  return <><Head title="Appearance" back="more" /><div className="col split"><Section title="Theme"><div className="seg" style={{ margin: 0 }}>{(["light", "dark", "system"] as const).map((t) => <button key={t} aria-pressed={s.theme === t} onClick={() => set("Theme changed", { theme: t })}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div></Section>
    <Section title="Colour"><div className="card"><div className="look"><Logo /><div><h3>{COLOURS[s.accent].name}</h3><p className="m">The logo, buttons and charts all follow it.</p></div></div>
      <div className="sws">{ACCENTS.map((k) => <button key={k} aria-pressed={s.accent === k} onClick={() => set("Colour changed", { accent: k })}><span className="dot" style={{ background: COLOURS[k].acc }}><Icon n="check" /></span>{COLOURS[k].name}</button>)}</div></div></Section></div></>;
}
/** Sends classes and dates to the calendar app, which can remind you on an iPhone too. */
function CalendarSheet() {
  const { d, s, today, close, toast } = useApp(), [until, setUntil] = useState(() => classesEnd(d, today)), [error, setError] = useState("");
  const save = async () => {
    if (!until || until < today) return setError("Choose a day that has not passed.");
    // The Android app already reminds you, so its file has no alerts of its own.
    const { text, count } = calendarFile(d, today, until, s.reminders && !isApp);
    if (!count) return setError("There is nothing to add yet. Add classes, exams or meetings first.");
    try { await saveFile(`UpGrade-calendar-${today}.ics`, text, "text/calendar"); close(); toast("Open the file to add it to your calendar"); } catch { setError("The file could not be saved. Please try again."); }
  };
  return <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); void save(); }}><h2 id="dt">Add to your calendar</h2><p>You get one file with your classes, meetings, exams and deadlines. Open it to add them to Apple, Google, Samsung or Outlook calendar.</p>
    {d.slots.length > 0 && !s.hidden.includes("week") && <label className="f" htmlFor="until">Classes repeat until<input id="until" type="date" value={until} onChange={(e) => { setError(""); setUntil(e.target.value); }} /></label>}
    <p className="m">It is a copy, so later changes here don’t reach your calendar. Exams and meetings show as one hour. {!isApp && s.reminders && "Some calendars use their own alert times."}</p>
    {error && <p className="err" role="alert">{error}</p>}<div className="two acts2"><button type="button" className="btn q" onClick={close}>Cancel</button><button className="btn">Get the file</button></div></form>;
}
export function Reminders() {
  const { d, s, toast, open } = useApp(), set = useSet(), [allowed, setAllowed] = useState<boolean | null>(null), [n] = useState(() => reminders(d, new Date()).length);
  useEffect(() => { const f = () => void remindersAllowed().then(setAllowed); f(); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);
  const ask = async () => { const ok = await allowReminders(); setAllowed(ok); if (ok) dispatchEvent(new Event("upgrade-reminders")); else toast("Turn on notifications for UpGrade in your phone’s settings."); };
  return <><Head title="Reminders" back="more" /><div className="stack thin">
    {!isApp ? <div className="card stack"><p className="m">Reminders work in the UpGrade Android app. A web page can’t remind you while it is closed, but your calendar can.</p>{!isIos && <a className="btn q" href={APK}>Get the Android app</a>}</div> : allowed === false && <div className="card stack"><h2>Notifications are off</h2><p className="m">Allow them so UpGrade can remind you, even when it is closed.</p><button className="btn" onClick={ask}>Allow notifications</button></div>}
    <List><Switch on={s.reminders} label="Remind me" change={() => set(s.reminders ? "Reminders off" : "Reminders on", { reminders: !s.reminders })} /><label className="row" htmlFor="db"><span className="g">Day-before reminders come at</span><input className="num wide-num" id="db" type="time" value={s.dayBefore} onChange={(e) => e.target.value && set("Time changed", { dayBefore: e.target.value })} /></label></List>
    <p className="m">Exams and assignments: the day before. Classes: an hour before. Meetings and exam duties: both.</p>
    <button className={`btn ${isApp ? "q" : ""}`} onClick={() => open(<CalendarSheet />)}><Icon n="today" />Add to your calendar</button>
    {isApp && allowed && <p className="m">{n} reminder{n === 1 ? "" : "s"} set.</p>}</div></>;
}
export function BackupPage() {
  const { store, s, today, act, open, close, toast } = useApp(), file = useRef<HTMLInputElement>(null), [old, setOld] = useState<string>();
  useEffect(() => { void store.recovery().then(setOld); }, [store]);
  const name = (x = "") => { const t = new Date(); return `UpGrade-backup${x}-${today}-${[t.getHours(), t.getMinutes(), t.getSeconds()].map((n) => String(n).padStart(2, "0")).join("")}.json`; }, set = (w: string) => act("Backup noted", (x) => x.patch("settings", "main", { lastBackup: w }));
  const save = async () => { try { await saveFile(name(), await store.backup()); open(<div className="stack"><h2 id="dt">Did the file save?</h2><p className="m">Check that you can see it, for example in Google Drive or Downloads.</p><div className="two"><button className="btn q" onClick={close}>Not yet</button><button className="btn" onClick={async () => { await set(today); close(); }}>Yes, it saved</button></div></div>); } catch { toast("The file could not be saved. Please try again."); } };
  const keep = async () => { try { await saveToPhone(name(), await store.backup()); await act("", (x) => x.patch("settings", "main", { lastBackup: today })); toast("Saved in Documents, in the UpGrade folder"); } catch (e) { console.error(e); toast("It could not be saved here. Send it to another app instead."); } };
  const preview=(text:string)=>{
      const { data, savedAt } = readBackup(text), day = savedAt.slice(0, 10);
      open(<div className="stack"><h2 id="dt">Restore this backup?</h2><p>Saved {/^\d{4}-/.test(day) ? dayInline(day, today) : "earlier"}. It has {data.papers.length} papers, {data.groups.length} groups, {data.courses.length} courses, {data.journal.length} academic records and {data.tasks.length} tasks.</p><PickRecords incoming={data}/><p className="m">It replaces everything in the app now. One copy of what you have now is kept, in case you change your mind.</p><div className="two"><button className="btn q" onClick={close}>Cancel</button><button className="btn" onClick={async () => { try { await store.restore(data); setOld(await store.recovery()); close(); toast("Backup restored"); } catch { toast("Restoring failed, so nothing was changed."); } }}>Restore</button></div></div>);
  };
  const read = async (f?:File)=>{
    if(!f)return;
    try {
      if(f.size>4e7)throw Error("That file is too large to be a backup.");
      preview(await f.text());
    } catch (e) { toast((e as Error).message); } finally { if (file.current) file.current.value = ""; }
  };
  const ago = s.lastBackup ? daysBetween(s.lastBackup, today) : null;
  return <><Head title="Backup and restore" back="more" /><div className="card stack thin"><h2>{ago === null ? "No backup yet" : ago <= 0 ? "Backed up today" : `Last backup ${ago} day${ago === 1 ? "" : "s"} ago`}</h2><p className="m">Everything stays on this device. A backup is one file you keep somewhere safe, and it moves your data to a new phone. It includes your students’ names and emails, so keep it private.</p>{isApp ? <><button className="btn" onClick={keep}>Save to this phone</button><button className="btn q" onClick={save}>Send to Drive or another app</button><p className="m">Send a copy somewhere else now and then, in case you lose the phone.</p></> : <button className="btn" onClick={save}>Save a backup file</button>}<button className="btn q" onClick={() => file.current?.click()}>Restore from a file</button><input ref={file} type="file" id="restore" accept={isApp ? undefined : ".json,application/json"} hidden onChange={(e) => void read(e.target.files?.[0])} />
    <Encrypted preview={preview}/><Bin/>
    {old && <Link onClick={() => void saveFile(name("-before-restore"), old).catch(() => toast("The file could not be saved."))}>Save the copy from before the last restore</Link>}</div></>;
}
