import {useState} from "react";
import {useApp,Link} from "./ui";
import {addDays,iso,parse,clock} from "./dates";
import {inSession} from "./academic";
import {eventShown,eventTitle} from "./logic";
import {editEvent,SlotForm} from "./forms";

export function Month(){
 const {d,s,shown,open,act,today}=useApp();
 const [day,select]=useState(today),[week,set]=useState(false);
 const date=parse(day), first=day.slice(0,8)+"01";
 const start=week?addDays(day,-date.getDay()):addDays(first,-parse(first).getDay());
 const change=(step:number)=>select(week?addDays(day,7*step):iso(new Date(date.getFullYear(),date.getMonth()+step,1)));
 const events=d.events.filter(e=>!e.done&&eventShown(e,d,s.hidden));
 const counts=new Set([...events,...d.dates,...d.tasks.filter(t=>!t.done)].map(e=>e.date));
 const slots=(key:string)=>shown("week")?d.slots.filter(x=>x.day===parse(key).getDay()&&inSession(d,x,key)):[];
 const classes=slots(day);
 const agenda=[
 ...classes.map(x=>({id:x.id,time:x.start,title:x.title,place:x.place,edit:()=>open(<SlotForm x={x}/>),move:false})),
 ...events.filter(e=>e.date===day).map(e=>({id:e.id,time:e.time,title:eventTitle(e,d),place:e.place,edit:()=>open(editEvent(e)),move:true}))
 ].sort((a,b)=>a.time.localeCompare(b.time));
 return <section className="card records">
 <div className="h"><button aria-label="Previous period" className="stepper" onClick={()=>change(-1)}>‹</button><h2>{date.toLocaleDateString("en",{month:"long",year:"numeric"})}</h2><button className="stepper" aria-label="Next period" onClick={()=>change(1)}>›</button></div>
 <div className="h"><Link onClick={()=>select(today)}>Jump to today</Link><Link onClick={()=>set(!week)}>{week?"Show month":"Show week"}</Link></div>
 <div className="month">{["Su","Mo","Tu","We","Th","Fr","Sa"].map(v=><small key={v}>{v}</small>)}
 {Array.from({length:week?7:42},(_,i)=>{
 const key=addDays(start,i),busy=counts.has(key)||slots(key).length>0;
 return <button key={key} aria-label={key+(busy?" scheduled":"")} aria-pressed={key===day} className={(busy?"busy ":"")+(key.slice(0,7)!==day.slice(0,7)?"m":"")} onClick={()=>select(key)}
 onDragOver={e=>e.preventDefault()} onDrop={e=>{
 e.preventDefault();const id=e.dataTransfer.getData("application/upgrade-event");
 if(events.some(x=>x.id===id))void act("Moved to "+key,w=>w.patch("events",id,{date:key}));
 }}>{Number(key.slice(8))}</button>})}</div>
 <h3>{date.toLocaleDateString("en",{weekday:"long",month:"short",day:"numeric"})}</h3>
 {classes.some(x=>classes.some(y=>x!==y&&x.start<y.end&&y.start<x.end))&&<p className="err">Weekly times overlap</p>}
 {agenda.map(x=><button className="row" key={x.id} onClick={x.edit} draggable={x.move} onDragStart={e=>e.dataTransfer.setData("application/upgrade-event",x.id)}><b>{clock(x.time)}</b><span>{x.title}<small> {x.place}</small></span></button>)}
 {[...d.dates,...d.tasks.filter(t=>!t.done)].filter(x=>x.date===day).map(x=><p key={x.id}>{x.title}</p>)}
 {!agenda.length&&!counts.has(day)&&<small>Nothing scheduled</small>}
 </section>;
}

import {academicDates} from "./calendar";
import {uid} from "./store";
export function DateImport(){
 const {act,toast}=useApp(),[list,set]=useState<ReturnType<typeof academicDates>>([]);
 return <details className="card record"><summary>Import academic dates</summary>
 <p className="m">Choose an .ics file with all-day events. Only start dates are added. Timed events, repeating events and existing dates are skipped.</p>
 <input aria-label="Calendar file" type="file" accept=".ics,text/calendar" onChange={async e=>{
   const file=e.target.files?.[0];e.target.value="";set([]);
   if(!file)return;
   if(file.size>2000000)return toast("Choose a calendar under 2 MB");
   const rows=academicDates(await file.text());
   if(!rows.length||rows.length>1000)return toast("Choose a file with 1–1,000 all-day dates");
   set(rows);
 }}/>
 {list.slice(0,8).map(x=><small key={x.date+x.title}>{x.date} · {x.title}</small>)}
 {!!list.length&&<button className="btn" onClick={async()=>{
   if(await act("Dates imported",async w=>{
     const existing=new Set((await w.all("dates")).map(x=>x.date+x.title));
     for(const x of list)if(!existing.has(x.date+x.title))await w.put("dates",{...x,id:uid()});
   }))set([]);
 }}>Import from {list.length} dates</button>}
 </details>
}
