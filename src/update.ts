import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { z } from "zod";

/** Android only. A browser gets new versions through its offline copy instead (see main.tsx). */
export type Release = { version: string; url: string; sha256: string };
const LATEST = "https://api.github.com/repos/SunzidAshraf/upgrade/releases/latest", FILES = "https://github.com/SunzidAshraf/upgrade/releases/download/";
const HALF_DAY = 12 * 3600_000, KEY = "upgrade-update";
const shape = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/), url: z.string().startsWith(FILES), sha256: z.string().regex(/^[0-9a-f]{64}$/) });

export function newer(a: string, b: string) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** Takes only what the update needs from GitHub's answer. Anything unexpected means no update. */
export function readRelease(raw: unknown): Release | null {
  const r = raw as { tag_name?: unknown; assets?: { name?: unknown; browser_download_url?: unknown; digest?: unknown }[] } | null;
  const file = Array.isArray(r?.assets) ? r.assets.find((a) => a?.name === "UpGrade.apk") : undefined;
  const x = shape.safeParse({ version: String(r?.tag_name ?? "").replace(/^v/, ""), url: file?.browser_download_url, sha256: String(file?.digest ?? "").replace(/^sha256:/, "") });
  return x.success ? x.data : null;
}

const Updater = registerPlugin<{
  download(o: { url: string; sha256: string }): Promise<void>;
  install(): Promise<void>;
  addListener(e: "progress", f: (x: { percent: number }) => void): Promise<PluginListenerHandle>;
  addListener(e: "stopped", f: (x: { cancelled: boolean }) => void): Promise<PluginListenerHandle>;
}>("Updater");

type State = { release: Release | null; step: "ready" | "loading" | "waiting" | "installing" | "failed"; percent: number };
let state: State = { release: null, step: "ready", percent: 0 }, listening = false;
export const updateState = () => state;
const set = (x: Partial<State>) => { state = { ...state, ...x }; dispatchEvent(new Event(KEY)); };
export const onUpdate = (f: () => void) => { addEventListener(KEY, f); return () => removeEventListener(KEY, f); };

/** Asks GitHub which version is the newest, at most twice a day unless the person asks. Sends nothing about them. */
export async function checkUpdate(asked = false): Promise<"new" | "none" | "failed"> {
  if (!Capacitor.isNativePlatform()) return "none";
  let saved: { at: number; release: Release | null } = { at: 0, release: null };
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s) saved = { at: Number(s.at) || 0, release: shape.safeParse(s.release).data ?? null }; } catch { /* asks again */ }
  let release = saved.release;
  const age = Date.now() - saved.at;
  if (asked || age < 0 || age > HALF_DAY) {
    try {
      const r = await fetch(LATEST, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(r.status));
      release = readRelease(await r.json());
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), release })); } catch { /* asks again next time */ }
    } catch { if (asked) return "failed"; }
  }
  const found = release && newer(release.version, __VERSION__) ? release : null;
  if (state.step === "ready" || state.step === "failed") set({ release: found, step: "ready" });
  return found ? "new" : "none";
}
/** Downloads, checks and installs. Android then closes UpGrade and replaces it; the data stays. */
export async function runUpdate() {
  const { release, step } = state;
  if (!release || step === "loading" || step === "installing") return;
  try {
    if (!listening) {
      listening = true;
      await Updater.addListener("progress", ({ percent }) => { if (state.step === "loading") set({ percent }); });
      await Updater.addListener("stopped", ({ cancelled }) => set({ step: cancelled ? "ready" : "failed" }));
    }
    if (step !== "waiting") {
      set({ step: "loading", percent: 0 });
      await Updater.download({ url: release.url, sha256: release.sha256 });
      // Never close a form that is being filled in. The person taps once more when they are done.
      if (document.querySelector("dialog[open]")) return set({ step: "waiting" });
    }
    set({ step: "installing" });
    await Updater.install();
  } catch (e) { console.error(e); set({ step: "failed" }); }
}
export const updateText = ({ release, step, percent }: State) => ({ ready: `Update to ${release?.version}`, loading: `Downloading ${percent}%`, waiting: "Finish the update", installing: "Installing. UpGrade closes when it is done.", failed: "Update failed. Try again" })[step];
