import Dexie, { type Table as DexieTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { Backup, SINCE, TABLES, emptyData, newSettings, schemas, type Data, type Row, type Table } from "./model";
import { iso } from "./dates";
import { sample, thesisChapters, thesisSteps } from "./sample";

export type Mode = "personal" | "demo";
const KEY = "upgrade-mode";
export const getMode = () => { try { return localStorage.getItem(KEY) as Mode | null; } catch { return null; } };
export const setMode = (m: Mode | null) => { try { m ? localStorage.setItem(KEY, m) : localStorage.removeItem(KEY); } catch { /* private window */ } };

/**
 * A second copy as plain files, only in the Android app. If the phone loses power during a save, Android can drop later
 * entries or the whole database at the next start. Two files take turns, so a bad write never spoils both.
 */
export type Copies = { read: () => Promise<string[]>; write: (slot: number, json: string) => Promise<void> };
const REV = "rev";

export class Store {
  db: Dexie;
  private queue: Promise<void> = Promise.resolve();
  private waiting = false;
  constructor(public mode: Mode, private copies?: Copies) {
    this.db = new Dexie(mode === "demo" ? "upgrade-demo" : "upgrade-personal", { chromeTransactionDurability: "strict" }); // A save counts only once it is on the disk, so a phone that loses power keeps it.
    const keys = (l: Table[]) => Object.fromEntries(l.map((t) => [t, "id"]));
    this.db.version(1).stores({ ...keys(TABLES.filter((t) => !SINCE[t])), recovery: "id" });
    for (const v of [2, 3, 4, 5]) this.db.version(v).stores(keys(TABLES.filter((t) => SINCE[t] === v)));
    this.db.version(6).stores({journal:"id,kind"});
  }
  table<T extends Table>(t: T) { return this.db.table(t) as DexieTable<Row<T>, string>; }
  async read(home = false): Promise<Data> {
    const d = emptyData();
    await this.db.transaction("r", TABLES, async () => {
      await Promise.all(TABLES.map(async (t) => {
        if(home && ["documents","readings","experiments","history","options"].includes(t))return;
        if(home && t==="journal"){
          d.journal=await this.table(t).where("kind").anyOf("term","attendance","profile","meeting","decision","standing","funding","revision","publication","goal","study").toArray();
          return;
        }
        (d[t] as unknown[]) = await this.db.table(t).toArray();
      }));
    });
    return d;
  }
  /** Every save has a number. A copy with a higher one means the database lost something. */
  private async rev() { return Number(((await this.db.table("recovery").get(REV)) as { json: string } | undefined)?.json ?? 0); }
  private async next() { await this.db.table("recovery").put({ id: REV, json: String((await this.rev()) + 1) }); }
  /** Brings the copy up to date. Saves that come quickly after each other share one write. */
  copy() {
    const { copies } = this;
    if (!copies || this.waiting) return this.queue;
    this.waiting = true;
    return (this.queue = this.queue.then(async () => {
      this.waiting = false;
      const [rev, data] = await this.db.transaction("r", [...TABLES, "recovery"], async () => [await this.rev(), await this.read()] as const);
      await copies.write(rev % 2, JSON.stringify({ app: "UpGrade", version: 2, savedAt: new Date().toISOString(), rev, data }));
    }).catch((e) => console.warn("The second copy could not be written", e)));
  }
  private async newestCopy() {
    const all = (await this.copies?.read().catch(() => [])) ?? [];
    return all.flatMap((json) => { try { return [{ rev: Number((JSON.parse(json) as { rev?: number }).rev) || 0, data: readBackup(json).data }]; } catch { return []; } }).sort((a, b) => b.rev - a.rev)[0];
  }
  async start(hidden: string[] = []) {
    const spare = await this.newestCopy();
    await this.db.transaction("rw", [...TABLES, "recovery"], async () => {
      const here = await this.db.table("settings").get("main");
      if (spare?.data.settings.length && (!here || spare.rev > (await this.rev()))) {
        for (const t of TABLES) { await this.db.table(t).clear(); await this.db.table(t).bulkPut(spare.data[t]); }
        await this.db.table("recovery").put({ id: REV, json: String(spare.rev) });
        return;
      }
      if (here) return;
      const today = iso(new Date());
      const d = this.mode === "demo" ? sample(today) : { ...emptyData(), steps: thesisSteps(), chapters: thesisChapters(), settings: [newSettings(today, hidden)] };
      for (const t of TABLES) await this.db.table(t).bulkPut(d[t]);
    });
    void this.copy();
  }
  /** Runs one change as a single transaction and returns a function that undoes exactly that change. */
  async change(fn: (w: Writer) => Promise<void> | void) {
    const before = new Map<string, [Table, string, unknown]>();
    await this.db.transaction("rw", [...TABLES, "recovery"], async () => {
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
      const removed=[];
      for(const [table,id,old] of before.values()){
        if(old && !(await this.db.table(table).get(id)))removed.push({table,id,old});
      }
      if(removed.length){
        const bin=this.db.table("recovery");
        await bin.put({id:"trash-"+new Date().toISOString()+"-"+uid(),removed});
        const stale=await bin.where("id").startsWith("trash-").reverse().offset(20).primaryKeys();
        if(stale.length)await bin.bulkDelete(stale);
      }
      await this.next();
    });
    void this.copy();
    return async () => {
      await this.db.transaction("rw", [...TABLES, "recovery"], async () => {
        for (const [t, id, old] of before.values()) old ? await this.db.table(t).put(old) : await this.db.table(t).delete(id);
        await this.next();
      });
      void this.copy();
    };
  }
  async recoverDeleted(key:string) {
    if(!key.startsWith("trash-"))throw Error("Invalid recovery entry");
    await this.db.transaction("rw",[...TABLES,"recovery"],async()=>{
      const bin=this.db.table("recovery"), item=await bin.get(key);
      if(!item)throw Error("Entry missing");
      for(const {table,old} of item.removed as {table:Table;old:unknown}[]){
        await this.db.table(table).add(schemas[table].parse(old));
      }
      const data=await this.read();
      readBackup(JSON.stringify({app:"UpGrade",version:2,savedAt:"",data}));
      await bin.delete(key);await this.next();
    });
    void this.copy();
  }
  async backup() {
    return JSON.stringify({ app: "UpGrade", version: 2, savedAt: new Date().toISOString(), data: await this.read() }, null, 1);
  }
  /** Replaces everything after keeping one copy of what was here. All or nothing. */
  async restore(d: Data) {
    const old = await this.backup();
    await this.db.transaction("rw", [...TABLES, "recovery"], async () => {
      await this.db.table("recovery").put({ id: "last", json: old });
      for (const t of TABLES) { await this.db.table(t).clear(); await this.db.table(t).bulkPut(d[t]); }
      if (!d.settings.length) await this.db.table("settings").put(newSettings(iso(new Date())));
      await this.next();
    });
    void this.copy();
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
  if (((raw as { version?: number }).version ?? 0) > 2) throw new Error("This backup is from a newer UpGrade. Update the app first.");
  if ((raw as {version?:number}).version===2 && !Array.isArray((raw as {data?:Data}).data?.journal)) throw Error("The academic records are missing from this backup.");
  const r = Backup.safeParse(raw);
  if (!r.success) throw new Error("This backup is damaged, so nothing was changed.");
  const d = r.data.data as Data;
  for (const t of TABLES) if (new Set(d[t].map((x) => x.id)).size !== d[t].length) throw new Error("This backup has repeated entries, so nothing was changed.");
  const has = (t: Table, id: string) => d[t].some((x) => x.id === id);
  if (d.groupTasks.some((x) => !has("groups", x.groupId)) || d.payments.some((x) => !has("bills", x.billId)))
    throw new Error("Parts of this backup are missing, so nothing was changed.");
  return { data: d, savedAt: r.data.savedAt };
}
export function useData(s:Store,home:boolean){
  const result=useLiveQuery(async()=>({home,data:await s.read(home)}),[s,home]);
  // Never expose a partial snapshot to a full-data screen.
  return result && (!result.home || home) ? result.data : undefined;
}
export const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
