import {useEffect,useState} from "react";
import {useApp, Link} from "./ui";
import {saveFile} from "./device";
import {seal,unseal} from "./vault";
import {readBackup,type Store} from "./store";
import {TABLES,type Data} from "./model";

async function protect(text:string,password:string):Promise<string>{
  if(typeof Worker==="undefined"){readBackup(text);return seal(text,password);}
  const worker=new Worker(new URL("./protect.worker.ts",import.meta.url),{type:"module"});
  try{
    return await new Promise<string>((resolve,reject)=>{
      worker.onmessage=e=>e.data?resolve(e.data):reject(Error("Could not verify backup"));
      worker.onerror=reject;
      worker.postMessage({text,password});
    });
  }finally{worker.terminate();}
}
const sessions=new WeakMap<Store,string>();
type Copy={id:string};
async function history(store:Store):Promise<{id:string}[]> {
  return (await store.db.table("recovery").where("id").startsWith("snapshot-").reverse().primaryKeys()).map(id=>({id:String(id)}));
}
async function snapshot(store:Store,password:string){
  const backup=await store.backup();
  const json=await protect(backup,password);
  await store.db.transaction("rw","recovery",async()=>{
    await store.db.table("recovery").put({id:"snapshot-"+new Date().toISOString(),json});
    const older=(await history(store)).slice(5);
    await store.db.table("recovery").bulkDelete(older.map(x=>x.id));
  });
}
export function Snapshots(){
  const {store,d,toast}=useApp();
  useEffect(()=>{
    const key=sessions.get(store);
    if(!key)return;
    const timer=setTimeout(()=>sessions.get(store)===key && void snapshot(store,key).catch(()=>toast("Automatic copy failed")),4000);
    return ()=>clearTimeout(timer);
  },[store,d,toast]);
  return null;
}
export function Encrypted({preview}:{preview:(text:string)=>void}){
  const {store,toast}=useApp();
  const [password,setPassword]=useState(""),[enabled,setEnabled]=useState(sessions.has(store)),[copies,setCopies]=useState<Copy[]>([]);
  const refresh=()=>void history(store).then(setCopies);
  useEffect(refresh,[store]);
  async function unlock(json:string){
    try{preview(await unseal(json,password));}
    catch{toast("Check the password and encrypted file.");}
  }
  return <details className="record" onToggle={refresh}><summary>Encrypted copies</summary>
    <p className="m">Use a unique passphrase of at least 12 characters. Keep it somewhere safe. Lost passwords cannot be recovered. Only these copies are encrypted.</p>
    <label className="f">Backup password<input type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <button className="btn q" disabled={password.length<12} onClick={async()=>{
      try{await saveFile("UpGrade-private-"+Date.now()+".json",await protect(await store.backup(),password));}
      catch{toast("Could not export the encrypted file.");}
    }}>Export encrypted file</button>
    <label className="f">Preview encrypted file<input type="file" disabled={!password} accept=".json" onChange={async e=>{
      const f=e.target.files?.[0]; e.target.value="";
      if(f && f.size<=6e7)await unlock(await f.text());else if(f) toast("File too large");
    }}/></label>
    <p className="m">Keep five local versions after changes while this session stays open. Export a file separately for a lost device.</p>
    <button className="btn q" disabled={!enabled&&password.length<12} onClick={async()=>{
      if(enabled){sessions.delete(store); setEnabled(false);setPassword("");return;}
      try{await snapshot(store,password);sessions.set(store,password);setEnabled(true);refresh();setPassword("");}
      catch{toast("Could not create a local copy.");}
    }}>{enabled?"Stop automatic copies":"Start copies for this session"}</button>
    {copies.map(c=><Link key={c.id} onClick={async()=>{const row=await store.db.table("recovery").get(c.id);if(row)await unlock(row.json);else refresh();}}>Preview {new Date(c.id.slice(9)).toLocaleString()}</Link>)}
  </details>;
}

import { compare,merge } from "./merge";
function describe(value:unknown):string {
  if(Array.isArray(value))return value.map(describe).join("\n");
  if(value&&typeof value==="object")return Object.entries(value).filter(([k,v])=>k!=="id" && v!=="" && v!=null)
    .map(([k,v])=>k==="pdf"&&String(v).length>500?"PDF attachment":k+" · "+describe(v)).join("\n");
  return String(value);
}
export function PickRecords({incoming}:{incoming:Data}){
  const {d,act,close}=useApp();
  const [selected,setSelected]=useState(new Set<string>()),[error,fail]=useState(false);
  const changes=compare(d,incoming);
  const conflicts=changes.filter(x=>x.old).length;
  return <details className="record"><summary>Recover individual records</summary>
    {!changes.length?<p>No differences in incoming records.</p>:<>
      <p>{changes.length-conflicts} new · {conflicts} different</p>
      <p className="m">Only checked records will be copied. Unchecked and device-only records stay here. Select related courses with their notes and attendance.</p>
      <Link onClick={()=>setSelected(new Set(changes.filter(x=>!x.old).map(x=>x.key)))}>Select new records only</Link>
      {TABLES.map(t=>{
        const rows=changes.filter(x=>x.table===t);
        if(!rows.length)return null;
        return <details className="record" key={t}><summary>{t} ({rows.length})</summary>
          {rows.map(({row,old,key})=><section key={key}>
            <label><input type="checkbox" checked={selected.has(key)} onChange={e=>{
              const next=new Set(selected);
              if(e.target.checked)next.add(key);else next.delete(key);setSelected(next);
            }}/> {old?"Replace":"Add"} · {String("title" in row?row.title:"code" in row?row.code:"name" in row?row.name:"kind" in row?row.kind:row.id)}</label>
            <details><summary>Compare</summary>
              {old&&<><b>This device</b><p className="pre">{describe(old)}</p></>}
              <b>Incoming file</b><p className="pre">{describe(row)}</p>
            </details>
          </section>)}
        </details>;
      })}
      {error&&<p role="alert">Nothing copied. Check linked or duplicate entries and reopen the file if data changed.</p>}
      <button className="btn q" disabled={!selected.size} onClick={async()=>{
        if(await act("Records copied",w=>merge(w,d,incoming,selected)))close();else fail(true);
      }}>Copy selected ({selected.size})</button>
    </>}
  </details>;
}

export function Bin(){
 const {store,toast}=useApp();
 const [space,setSpace]=useState(""),[entries,update]=useState<{id:string;removed:{table:string;old:{name?:string;title?:string;code?:string}}[]}[]>([]);
 const refresh=async()=>{
   update(await store.db.table("recovery").where("id").startsWith("trash-").reverse().toArray());
   const estimate=await navigator.storage?.estimate?.();
   if(estimate?.usage)setSpace((estimate.usage/1048576).toFixed(1)+" MB used on this device");
 };
 return <details className="record" onToggle={e=>{if(e.currentTarget.open)void refresh()}}><summary>Recently deleted and storage</summary>
 <small>{space}</small>
 <p className="m">The last 20 deletion batches stay on this device. Recovery stops if an entry already exists.</p>
 {entries.map(item=><div key={item.id}>
 <p>{item.removed.slice(0,3).map(({old,table})=>old.title||old.code||old.name||table).join(", ")}</p>
 <small>{new Date(item.id.slice(6,30)).toLocaleString()}</small>
 <Link onClick={async()=>{try{await store.recoverDeleted(item.id);await refresh();toast("Recovered");}catch{toast("Cannot recover. Check for duplicates or missing linked records.");}}}>Recover {item.removed.length} entries</Link>
 </div>)}
 <Link onClick={async()=>{try{readBackup(await store.backup());toast("Current data passed backup validation");}catch{toast("Backup validation failed");}}}>Check data integrity</Link>
 </details>;
}
