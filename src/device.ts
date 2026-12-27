import { Capacitor } from "@capacitor/core";
import type { Reminder } from "./logic";

export const isApp = Capacitor.isNativePlatform();
const ua = navigator.userAgent;
/** iPads say they are Macs, but a Mac has no touch screen. */
export const isIos = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
export const installed = isApp || matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
type Prompt = Event & { prompt: () => Promise<unknown> };
let prompt: Prompt | null = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e as Prompt; dispatchEvent(new Event("upgrade-install")); });
export const canInstall = () => prompt !== null;
export async function install() { const p = prompt; prompt = null; await p?.prompt(); }

let last = "", queue: Promise<void> = Promise.resolve();

/** Asks once for permission, in answer to a tap. */
export async function allowReminders() {
  if (!isApp) return false;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return (await LocalNotifications.requestPermissions()).display === "granted";
}
export async function remindersAllowed() {
  if (!isApp) return false;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return (await LocalNotifications.checkPermissions()).display === "granted";
}
/** Replaces every alarm with the current list. Runs one at a time so two changes never mix. */
export function setReminders(list: Reminder[], colour: string) {
  if (!isApp) return Promise.resolve();
  const key = colour + JSON.stringify(list);
  return (queue = queue.then(async () => {
    if (key === last) return;
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    await LocalNotifications.createChannel({ id: "reminders", name: "Reminders", description: "Classes, meetings, exams and deadlines", importance: 4, visibility: 0 });
    const old = (await LocalNotifications.getPending()).notifications;
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    if (list.length)
      await LocalNotifications.schedule({
        notifications: list.map((r, i) => ({
          id: i + 1, title: r.title, body: r.body, channelId: "reminders", iconColor: colour,
          schedule: r.weekly ? { on: { ...r.weekly, second: 0 }, allowWhileIdle: true } : { at: r.at, allowWhileIdle: true },
        })),
      });
    last = key;
  }).catch((e) => console.error("Reminders could not be set", e)));
}
/** Android only: keeps the file in Documents/UpGrade, where it stays even if the app is removed. */
export async function saveToPhone(name: string, content: string) {
  const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
  await Filesystem.writeFile({ path: `UpGrade/${name}`, data: content, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
}
/** The second copy of everything, in the app's own private folder. */
export const copies = !isApp ? undefined : {
  read: async () => {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    return Promise.all([0, 1].map(async (i) => { try { return String((await Filesystem.readFile({ path: `copy-${i}.json`, directory: Directory.Data, encoding: Encoding.UTF8 })).data); } catch { return ""; } }));
  },
  write: async (slot: number, data: string) => {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    await Filesystem.writeFile({ path: `copy-${slot}.json`, data, directory: Directory.Data, encoding: Encoding.UTF8 });
  },
};
/** Downloads the file on the web; opens the share screen on Android. */
export async function saveFile(name: string, content: string, type = "application/json") {
  if (isApp) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
    const { uri } = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: name, files: [uri] }); } catch (e) { if (!/cancel/i.test(String(e))) throw e; }
    return;
  }
  // An app on the iPhone Home Screen has no downloads, so use the share screen, which offers Save to Files.
  if (isIos) {
    const file = new File([content], name, { type });
    if (navigator.canShare?.({ files: [file] }))
      try { return await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
/** Android's back button closes a panel first, then goes back, then leaves the app. */
export async function onBack(handle: () => boolean) {
  if (!isApp) return;
  const { App } = await import("@capacitor/app");
  await App.addListener("backButton", ({ canGoBack }) => { if (handle()) return; canGoBack ? history.back() : App.exitApp(); });
}
export async function barStyle(dark: boolean) {
  if (!isApp) return;
  const { SystemBars, SystemBarsStyle } = await import("@capacitor/core");
  await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}
