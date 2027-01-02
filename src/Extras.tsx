import {useState} from "react";
import { Link,useApp } from "./ui";
import { addDays } from "./dates";
import { saveFile } from "./device";
import { cgpa } from "./logic";
import { rank,plain,kindOf,tally } from "./credits";
import type {Data} from "./model";

export function Weekly(){
  const {d,today,toast}=useApp(), start=addDays(today,-6);
  const meetings=d.journal.filter(x=>x.kind==="meeting"&&x.fields.date>=start&&x.fields.date<=today).sort((a,b)=>a.fields.date.localeCompare(b.fields.date));
  if(!meetings.length)return null;
  const lines=["Supervisor update",start+" to "+today,...meetings.flatMap(({fields:v})=>["",v.date,
    "Completed — "+v.work,"Decisions — "+v.decisions,"Open issues — "+v.issues,
    "Changes — "+v.changes,"Actions ("+v.status+") — "+v.actions,"Next meeting — "+v.next])];
  return <Link onClick={()=>void saveFile("Progress-"+today+".txt",lines.join("\n"),"text/plain").catch(()=>toast("Could not export report"))}>Export last seven days</Link>;
}
export function Attach(){
  const {d,act,toast}=useApp(), [key,setKey]=useState("");
  const current=d.documents.find(f=>f.id===key);
  if(!d.readings.length&&!d.documents.length)return null;
  async function add(file:File){
    if(file.size>6000000 || await file.slice(0,5).text()!=="%PDF-")return toast("Choose a PDF up to 6 MB.");
    const pdf=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(",")[1]);
      reader.onerror=reject;
      reader.readAsDataURL(file);
    });
    await act("PDF attached",async w=>{
      const list=await w.all("documents");
      if(list.some(x=>x.id===key)||!key||!(await w.all("readings")).some(x=>x.id===key))throw Error("Reading changed");
      if(list.reduce((n,f)=>n+f.pdf.length,0)+pdf.length>24000000)throw Error("Attachment capacity reached");
      await w.put("documents",{id:key,name:file.name,pdf});
    });
  }
  return <details className="record"><summary>PDF attachments</summary>
    <small>Up to 6 MB per paper, 18 MB total. Included in backups.</small>
    <label className="f">Paper<select value={key} onChange={e=>setKey(e.target.value)}>
      <option value="">Choose a paper</option>
      {d.readings.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}
      {d.documents.filter(f=>!d.readings.some(r=>r.id===f.id)).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
    </select></label>
    {current?<><Link onClick={()=>{
      const bytes=Uint8Array.from(atob(current.pdf),ch=>ch.charCodeAt(0));
      const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
      a.download=current.name.replace(/[^\w .-]/g,"_")+".pdf";a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }}>Download {current.name}</Link><Link onClick={()=>void act("PDF detached",w=>w.del("documents",key))}>Remove attachment</Link></>
    :key&&<input aria-label="Attach PDF" type="file" accept="application/pdf" onChange={e=>{const f=e.target.files?.[0];if(f)void add(f).catch(()=>toast("Could not read file"));}}/>}
  </details>;
}

export function audit(d:Data){
  const g=d.degree[0];
  if(!g||g.program==="other")return [];
  const decisions=d.journal.filter(x=>x.kind==="decision"&&x.fields.status==="Approved");
  const approved=(id:string,type:string)=>decisions.some(x=>x.owner===id&&x.fields.type===type);
  const active=d.courses.filter(c=>!["Withdrawal","Incomplete","Prerequisite"].some(t=>approved(c.id,t)));
  const taken=active.filter(c=>c.finished && !approved(c.id,"Transfer") && !approved(c.id,"Exemption"));
  const coursework=taken.filter(c=>!["none","thesis"].includes(kindOf(g,c.code,c.counts)));
  const excluded=coursework.filter(c=>c.grade==="C" && approved(c.id,"Grade exclusion"));
  const remaining=coursework.filter(c=>!excluded.includes(c));
  const progress=tally({...d,courses:active.filter(c=>!excluded.includes(c))},g);
  const lines=["Recorded credits after decisions · "+progress.done+" / "+progress.total];
  if(excluded.length && (excluded.length>2 || progress.done<progress.total || (cgpa(remaining)??0)<2.65))
    lines.push("Verify C exclusions with your department. Remaining credits, average or exclusion count need review.");
  lines.push("Coursework after recorded exclusions · "+(cgpa(remaining)?.toFixed(2)??"Pending"));
  const all=cgpa(taken);
  if(all!==null)lines.push("Cumulative including F · "+all.toFixed(2)+(all<2.5?" · Below graduation minimum":""));
  if(taken.filter(c=>c.grade==="F").length>=3)lines.push("Three or more F grades. Contact advising about continuation.");
  const terms=[...new Set(taken.map(c=>c.semester))].sort((a,b)=>(rank(a)??Infinity)-(rank(b)??Infinity));
  if(terms.some(t=>rank(t)===null))lines.push("Use season and year on each course for a chronological review.");
  else terms.forEach((term,i)=>{
    const value=cgpa(taken.filter(c=>rank(c.semester)!<=rank(term)!));
    if(value!==null)lines.push(term+" · "+value.toFixed(2)+(i>=1&&value<2.5?" · Continuation warning":""));
  });
  const seen=new Set<string>();
  for(const c of active.slice().sort((a,b)=>(rank(a.semester)??Infinity)-(rank(b.semester)??Infinity))){
    if(seen.has(plain(c.code)) && kindOf(g,c.code,c.counts)!=="thesis" && !approved(c.id,"Repeat"))lines.push("Check repeat approval · "+c.code);
    seen.add(plain(c.code));
  }
  return lines;
}
export function Standing(){
  const {d}=useApp(), lines=audit(d);
  return lines.length?<details className="record"><summary>Standing review</summary>
    {lines.map((line,i)=><p key={i}>{line}</p>)}<small>Includes only entered semesters. Transfers and exemptions require a separately recorded credit determination. Original grade projections stay unchanged.</small>
  </details>:null;
}