import Dexie, { type Table as DexieTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { Backup, SINCE, TABLES, emptyData, newSettings, schemas, type Data, type Row, type Table } from "./model";
import { iso } from "./dates";
import { sample, thesisChapters, thesisSteps } from "./sample";

export type Mode = "personal" | "demo";
const KEY = "upgrade-mode";
export const getMode = () => { try { return localStorage.getItem(KEY) as Mode | null; } catch { return null; } };
export const setMode = (m: Mode | null) => { try { m ? localStorage.setItem(KEY, m) : localStorage.removeItem(KEY); } catch { /* private window */ } };

export class Store {
  db: Dexie;
  constructor(public mode: Mode) {
    this.db = new Dexie(mode === "demo" ? "upgrade-demo" : "upgrade-personal");
    const keys = (l: Table[]) => Object.fromEntries(l.map((t) => [t, "id"]));
    this.db.version(1).stores({ ...keys(TABLES.filter((t) => !SINCE[t])), recovery: "id" });
    for (const v of [2, 3]) this.db.version(v).stores(keys(TABLES.filter((t) => SINCE[t] === v)));
  }
  table<T extends Table>(t: T) { return this.db.table(t) as DexieTable<Row<T>, string>; }
  async read(): Promise<Data> {
    const d = emptyData();
    await this.db.transaction("r", TABLES, async () => {
      await Promise.all(TABLES.map(async (t) => { (d[t] as unknown[]) = await this.db.table(t).toArray(); }));
    });
    return d;
  }
  async start(hidden: string[] = []) {
    await this.db.transaction("rw", TABLES, async () => {
      if (await this.db.table("settings").get("main")) return;
      const today = iso(new Date());
      const d = this.mode === "demo" ? sample(today) : { ...emptyData(), steps: thesisSteps(), chapters: thesisChapters(), settings: [newSettings(today, hidden)] };
      for (const t of TABLES) await this.db.table(t).bulkPut(d[t]);
    });
  }
  /** Runs one change as a single transaction and returns a function that undoes exactly that change. */
  async change(fn: (w: Writer) => Promise<void> | void) {
    const before = new Map<string, [Table, string, unknown]>();
    await this.db.transaction("rw", TABLES, async () => {
      const keep = async (t: Table, id: string) => {
        const k = `${t}/${id}`;
        if (!before.has(k)) before.set(k, [t, id, await this.db.table(t).get(id)]);
      };
      const w: Writer = {
        put: async (t, row) => { const ok = schemas[t].parse(row); await keep(t, ok.id); await this.db.table(t).put(ok); },
        patch: async (t, id, part) => {
          const old = await this.db.table(t).get(id);
          if (!old) return;
          const ok = schemas[t].parse({ ...old, ...part });
          await keep(t, id); await this.db.table(t).put(ok);
        },
        del: async (t, id) => { await keep(t, id); await this.db.table(t).delete(id); },
        all: (t) => this.table(t).toArray(),
      };
      await fn(w);
    });
    return () => this.db.transaction("rw", TABLES, async () => {
      for (const [t, id, old] of before.values()) old ? await this.db.table(t).put(old) : await this.db.table(t).delete(id);
    });
  }
  async backup() {
    return JSON.stringify({ app: "UpGrade", version: 1, savedAt: new Date().toISOString(), data: await this.read() }, null, 1);
  }
  /** Replaces everything after keeping one copy of what was here. All or nothing. */
  async restore(d: Data) {
    const old = await this.backup();
    await this.db.transaction("rw", [...TABLES, "recovery"], async () => {
      await this.db.table("recovery").put({ id: "last", json: old });
      for (const t of TABLES) { await this.db.table(t).clear(); await this.db.table(t).bulkPut(d[t]); }
      if (!d.settings.length) await this.db.table("settings").put(newSettings(iso(new Date())));
    });
  }
  async recovery() { return ((await this.db.table("recovery").get("last")) as { json: string } | undefined)?.json; }
}
export interface Writer {
  put<T extends Table>(t: T, row: Row<T>): Promise<void>;
  patch<T extends Table>(t: T, id: string, part: Partial<Row<T>>): Promise<void>;
  del(t: Table, id: string): Promise<void>;
  all<T extends Table>(t: T): Promise<Row<T>[]>;
}
/** Checks a backup file fully before anything is replaced. Throws a message people can read. */
export function readBackup(json: string): { data: Data; savedAt: string } {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error("This isn’t a backup file. Choose a file that UpGrade saved."); }
  if ((raw as { app?: string })?.app !== "UpGrade") throw new Error("This isn’t an UpGrade backup.");
  if (((raw as { version?: number }).version ?? 0) > 1) throw new Error("This backup is from a newer UpGrade. Update the app first.");
  const r = Backup.safeParse(raw);
  if (!r.success) throw new Error("This backup is damaged, so nothing was changed.");
  const d = r.data.data as Data;
  for (const t of TABLES) if (new Set(d[t].map((x) => x.id)).size !== d[t].length) throw new Error("This backup has repeated entries, so nothing was changed.");
  const has = (t: Table, id: string) => d[t].some((x) => x.id === id);
  if (d.groupTasks.some((x) => !has("groups", x.groupId)) || d.payments.some((x) => !has("bills", x.billId)))
    throw new Error("Parts of this backup are missing, so nothing was changed.");
  return { data: d, savedAt: r.data.savedAt };
}
export const useData = (s: Store) => useLiveQuery(() => s.read(), [s]);
export const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
