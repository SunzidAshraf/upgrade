import {useEffect,useState} from "react";
import {Head,Link,useApp} from "./ui";
import {Records} from "./Workspace";
import {addDays,parse} from "./dates";
import {bill,cgpa,marks} from "./logic";
import {rank} from "./credits";
import {uid} from "./store";

function Focus(){
 const {store,d,act,today}=useApp();
 const key="focus-"+store.mode;
 const [run,set]=useState<{course:string;start:number;duration:number}|null>(()=>JSON.parse(localStorage.getItem(key)||"null"));
 const [now,tick]=useState(Date.now()),[course,pick]=useState(d.courses.find(c=>!c.finished)?.id||d.courses[0]?.id||""),[minutes,length]=useState(25);
 useEffect(()=>{
 if(!run)return;
 const update=()=>{if(!document.hidden)tick(Date.now())};
 const timer=setInterval(update,1000);
 document.addEventListener("visibilitychange",update);
 return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",update)};
 },[run]);
 function clear(){localStorage.removeItem(key);set(null)}
 if(!course&&!run)return <small>Add a course in Grades to start studying.</small>;
 if(!run)return <>
 <label className="f">Course<select value={course} onChange={e=>pick(e.target.value)}>{d.courses.map(c=><option key={c.id} value={c.id}>{c.code} · {c.semester}</option>)}</select></label>
 <label className="f">Focus minutes<input type="number" min={1} max={180} value={minutes||""} onChange={e=>length(+e.target.value)}/></label>
 <button className="btn" disabled={!Number.isInteger(minutes)||minutes<1||minutes>180} onClick={()=>{
 const next={course,start:Date.now(),duration:minutes};localStorage.setItem(key,JSON.stringify(next));tick(next.start);set(next);
 }}>Start focus</button></>;
 const left=Math.max(0,Math.ceil((run.start+run.duration*60000-now)/1000));
 const elapsed=Math.min(run.duration,Math.floor((now-run.start)/60000));
 return <><h3>{d.courses.find(c=>c.id===run.course)?.code}</h3><p className="big">{left?Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"Time for a break"}</p>
 <button className="btn" disabled={elapsed<1} onClick={async()=>{
 if(await act("Study saved",w=>w.put("journal",{id:uid(),owner:run.course,kind:"study",fields:{date:today,title:"Focus",minutes:String(elapsed),status:"Completed"}})))clear();
 }}>Log {Math.max(0,elapsed)} minutes</button><Link onClick={clear}>Discard session</Link></>;
}
export default function Tools(){
 const {d,today,act,shown}=useApp();
 const start=addDays(today,-parse(today).getDay()),end=addDays(start,6);
 const weekly=d.journal.filter(j=>j.fields.date>=start&&j.fields.date<=end);
 const due=d.journal.find(j=>j.kind==="deck"&&j.fields.date<=today);
 const earned=d.courses.filter(c=>c.finished);
 const terms=[...new Set(earned.map(c=>c.semester))].sort((a,b)=>(rank(a)||0)-(rank(b)||0));
 const expenses=d.journal.filter(j=>j.kind==="expense");
 const total=d.bills.reduce((sum,b)=>sum+bill(b,d.payments).total,0);
 return <><Head title="Study tools" back="more"/><div className="col split">
 {shown("grades")&&<div className="col">
 <section className="card records"><h2>Focus</h2><Focus/></section>
 <section className="card records"><h2>This week</h2>
 {d.courses.filter(c=>!c.finished).map(c=>{
 const rows=weekly.filter(j=>j.owner===c.id);
 const sum=(kind:string,status?:string)=>rows.filter(j=>j.kind===kind&&(!status||j.fields.status===status)).reduce((n,j)=>n+Number(j.fields.minutes||0),0);
 const done=sum("study","Completed"),goal=sum("goal");
 return <div key={c.id}><b>{c.code}</b><p>{done} min studied · {sum("study","Planned")} planned{goal?" · "+goal+" goal":""}</p>{goal>0&&<progress value={done} max={goal}/>}</div>
 })}
 <Records kind="goal"/><Records kind="study"/><Records kind="revision"/>
 </section>
 <section className="card records"><h2>Practice</h2>
 {due?<details key={due.id} className="record"><summary>{due.fields.title}</summary><p className="pre">{due.fields.answer}</p>
 {[1,3,7,14].map(n=><Link key={n} onClick={()=>void act("Review scheduled",async w=>{
 const current=(await w.all("journal")).find(x=>x.id===due.id);
 if(current)await w.patch("journal",due.id,{fields:{...current.fields,date:addDays(today,n)}});
 })}>Review in {n} days</Link>)}</details>:<small>No cards due today</small>}
 <Records kind="deck"/></section></div>}
 <div className="col">{shown("grades")&&<section className="card records"><h2>Academic progress</h2>
 {terms.map((t,i)=>{
 const grade=cgpa(earned.filter(c=>c.semester===t));
 return <div key={t}><b>{t}</b><p>GPA {grade?.toFixed(2)} · CGPA {cgpa(earned.filter(c=>terms.indexOf(c.semester)<=i))?.toFixed(2)}</p><progress value={grade||0} max={4}/></div>})}
 {d.courses.filter(c=>!c.finished).map(c=>{const m=marks(c);return <p key={c.id}>{c.code} · {m.message}</p>})}</section>}
 {shown("tuition")&&<section className="card records"><h2>Degree expenses</h2><p>Tuition billed · ৳{total.toLocaleString()}</p>
 {d.bills.map(b=><p key={b.id}>{b.name} · ৳{bill(b,d.payments).total.toLocaleString()}</p>)}
 {[...new Set(expenses.map(e=>e.fields.type))].map(type=><p key={type}>{type} · ৳{expenses.filter(e=>e.fields.type===type).reduce((a,e)=>a+Number(e.fields.amount),0).toLocaleString()}</p>)}
 <b>Total recorded · ৳{(total+expenses.reduce((a,e)=>a+Number(e.fields.amount),0)).toLocaleString()}</b>
 <Records kind="expense"/><Records kind="funding"/></section>}</div></div></>;
}
