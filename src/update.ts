import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/** Android only. A browser gets new versions through its offline copy instead (see main.tsx). */
const HALF_DAY = 12 * 3600_000, KEY = "upgrade-update";
const readVersion = (x: unknown) => typeof x === "string" && /^\d+\.\d+\.\d+$/.test(x) ? x : null;

export function newer(a: string, b: string) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

const Updater = registerPlugin<{
  latest(): Promise<{ version: string }>;
  download(o: { version: string }): Promise<void>;
  install(): Promise<void>;
  addListener(e: "progress", f: (x: { percent: number }) => void): Promise<PluginListenerHandle>;
  addListener(e: "stopped", f: (x: { cancelled: boolean }) => void): Promise<PluginListenerHandle>;
}>("Updater");

type State = { version: string | null; step: "ready" | "loading" | "waiting" | "installing" | "failed"; percent: number };
let state: State = { version: null, step: "ready", percent: 0 }, listening = false;
export const updateState = () => state;
const set = (x: Partial<State>) => { state = { ...state, ...x }; dispatchEvent(new Event(KEY)); };
export const onUpdate = (f: () => void) => { addEventListener(KEY, f); return () => removeEventListener(KEY, f); };

/** Asks GitHub which version is the newest, at most twice a day unless the person asks. Sends nothing about them. */
export async function checkUpdate(asked = false): Promise<"new" | "none" | "failed"> {
  if (!Capacitor.isNativePlatform()) return "none";
  let at = 0, version: string | null = null;
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s) { at = Number(s.at) || 0; version = readVersion(s.version); } } catch { /* asks again */ }
  const age = Date.now() - at;
  if (asked || age < 0 || age > HALF_DAY) {
    try {
      version = readVersion((await Updater.latest()).version);
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), version })); } catch { /* asks again next time */ }
    } catch { if (asked) return "failed"; }
  }
  const found = version && newer(version, __VERSION__) ? version : null;
  if (state.step === "ready" || state.step === "failed") set({ version: found, step: "ready" });
  return found ? "new" : "none";
}
/** Downloads and installs. Android then closes UpGrade and replaces it; the data stays. */
export async function runUpdate() {
  const { version, step } = state;
  if (!version || step === "loading" || step === "installing") return;
  try {
    if (!listening) {
      listening = true;
      await Updater.addListener("progress", ({ percent }) => { if (state.step === "loading") set({ percent }); });
      await Updater.addListener("stopped", ({ cancelled }) => set({ step: cancelled ? "ready" : "failed" }));
    }
    if (step !== "waiting") {
      set({ step: "loading", percent: 0 });
      await Updater.download({ version });
      // Never close a form that is being filled in. The person taps once more when they are done.
      if (document.querySelector("dialog[open]")) return set({ step: "waiting" });
    }
    set({ step: "installing" });
    await Updater.install();
  } catch (e) { console.error(e); set({ step: "failed" }); }
}
export const updateText = ({ version, step, percent }: State) => ({ ready: `Update to ${version}`, loading: `Downloading ${percent}%`, waiting: "Finish the update", installing: "Installing. UpGrade closes when it is done.", failed: "Update failed. Try again" })[step];
