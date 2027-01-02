import { Attach, Standing, Weekly } from "./Extras";
import { useState } from "react";
import { Form, EventForm, SlotForm, type Field } from "./forms";
import { go, Head, Link, List, useApp } from "./ui";
import { GRADES, type Row } from "./model";
import { uid } from "./store";
import { attendance, metrics, inSession } from "./academic";
import { goalNeeds, rank, rules, tally } from "./credits";
import { bill, byTime, marks, cgpa } from "./logic";
import { DAYS, clock, parse, minutes, addDays } from "./dates";
import { saveFile } from "./device";

type Entry = Row<"journal">;
type Kind = Entry["kind"];
const names:Record<Kind,string> = {
  study:"Study sessions",expense:"Expenses",publication:"Submissions and reviews",deck:"Flashcards",resource:"Course library",goal:"Weekly goals",funding:"Scholarships and installments",dataset:"Datasets",revision:"Revision checklist",
  attendance:"Attendance",profile:"Course details",note:"Notes and resources",term:"Semesters",
  milestone:"Academic dates",thesis:"Thesis profile",meeting:"Supervisor meetings",
  review:"Literature matrix",run:"Experiment metrics",standing:"Academic standing",decision:"Course decisions"
};
const field=(k:string,label:string,type:Field["type"]="text",required=false):Field=>({k,label,type,required});
const select=(k:string,label:string,...values:string[]):Field=>({k,label,type:"select",options:values.map(v=>[v,v])});
const percent=(k:string,label:string):Field=>({k,label,type:"number",min:0,max:100});
const area=(k:string,label:string)=>field(k,label,"area");
const date=(k:string,label:string)=>field(k,label,"date");
const title=field("title","Title","text",true);
const fields:Record<Kind,Field[]>={
  study:[title,{...field("minutes","Minutes","number",true),min:1,max:1440},select("status","Session","Completed","Planned")],
  expense:[title,select("type","Category","Transport","Research","Publication","Materials","Other"),{...field("amount","Amount in taka","number",true),min:0},field("link","Receipt URL","url")],
  funding:[title,select("type","Type","Installment","Scholarship","Waiver"),{...field("amount","Amount in taka","number",true),min:0},select("status","Status","Pending","Confirmed","Paid"),area("notes","Requirements and renewal details")],
  publication:[title,field("venue","Conference or journal"),field("reference","Submission ID"),field("authors","Co-authors"),date("deadline","Next deadline"),select("status","Stage","Preparing","Submitted","Review","Revision","Accepted","Rejected","Camera ready","Published"),area("feedback","Reviewer comments"),area("response","Responses and changes"),field("doi","DOI"),field("link","Portal","url")],
  dataset:[title,field("version","Version"),field("link","Source","url"),area("notes","License, splits and preprocessing")],
  deck:[field("title","Question","text",true),{...area("answer","Answer"),required:true}],
  resource:[title,select("type","Type","Lecture","Slide","Question paper","Submission","Book","Code","Equation"),field("link","Address","url"),area("notes","Notes or source code"),select("status","Progress","Open","Done")],
  goal:[title,{...field("minutes","Target minutes","number",true),min:1}],
  revision:[title,select("status","Status","To revise","Ready"),area("notes","Topics and practice questions")],
  attendance:[select("status","Attendance","Present","Absent","Late","Excused","Cancelled","Rescheduled"),select("mode","Class","Regular","Makeup","Online"),field("session","Which session?"),area("notes","Notes")],
  profile:[field("faculty","Faculty"),field("contact","Contact and consultation hours"),field("ta","Teaching assistant"),field("section","Section"),percent("target","Attendance target (%)"),select("late","Count late as","Present","Absent"),percent("weight","Proportional attendance marks"),percent("progress","Syllabus completed (%)"),field("bonus","Bonus marks","number"),field("adjust","Moderation (+ or −)","number")],
  note:[title,field("link","Resource URL","url"),area("notes","Lecture notes")],
  term:[field("title","Semester name","text",true),field("start","Starts","date",true),field("end","Ends","date",true),select("status","Status","Active","Archived"),area("holidays","Holidays (YYYY-MM-DD, separated by commas)")],
  milestone:[select("type","Activity","Advising","Registration","Add/drop","Withdrawal","Midterms","Finals","Results","Holiday"),date("end","End date"),area("notes","Details")],
  thesis:[title,field("area","Research area"),field("supervisor","Supervisor"),field("co","Co-supervisor"),field("contact","Contact"),area("question","Research question"),area("problem","Problem statement"),area("objectives","Objectives"),area("methods","Methodology"),area("contribution","Expected contributions"),area("registration","Registration records"),percent("a","CSE700A (%)"),percent("b","CSE700B (%)"),date("proposal","Proposal submitted"),date("approved","Proposal approved"),area("prep","Defense preparation"),date("defense","Defense date"),area("feedback","Examiner feedback"),area("corrections","Required corrections"),date("submitted","Final submission"),date("accepted","Final approval")],
  meeting:[field("duration","Minutes","number"),area("agenda","Agenda"),area("work","Completed since last meeting"),area("feedback","Supervisor feedback"),area("decisions","Decisions"),area("changes","Required changes"),area("actions","Next actions"),select("status","Actions","Open","Done"),date("next","Next meeting"),area("issues","Outstanding issues")],
  review:[field("doi","DOI"),field("venue","Journal or conference"),area("problem","Research problem"),area("method","Methodology"),field("dataset","Dataset"),field("metrics","Metrics"),area("limitations","Limitations"),area("gap","Research gap"),area("future","Future work"),percent("score","Relevance (%)"),field("pdf","PDF link","url"),field("tags","Tags")],
  run:[field("model","Model"),field("dataset","Dataset version"),area("params","Hyperparameters"),field("seed","Random seed"),field("duration","Training duration"),field("hardware","Hardware"),field("commit","Git commit"),field("split","Dataset split"),area("ablation","Ablation study"),select("code","Code version recorded","Pending","Done"),select("data","Data and seed verified","Pending","Done"),select("repeat","Results reproduced","Pending","Done"),{...area("metrics","Metrics, e.g. F1=91, Accuracy=94"),required:true}],
  standing:[field("title","Semester","text",true),field("status","Official standing"),date("start","Program start date"),area("notes","Advising notes")],
  decision:[select("type","Decision","Prerequisite","Withdrawal","Incomplete","Grade exclusion","Repeat","Transfer","Exemption"),select("status","Status","Pending","Approved","Declined"),area("notes","Approval reference and details")]
};
const dated:Kind[]=["study","expense","revision","funding","goal","publication","deck","attendance","note","milestone","meeting","standing","decision"];
const single:Kind[]=["profile","thesis"];
export function Records({kind,owner=""}:{kind:Kind;owner?:string}) {
  const {d,today,open}=useApp();
  const [limit,more]=useState(30);
  const rows=d.journal.filter(x=>x.kind===kind && (!owner || x.owner===owner)).sort((a,b)=>(b.fields.date||b.fields.start||"").localeCompare(a.fields.date||a.fields.start||""));
  const choices:[string,string][]|undefined=["study","revision","deck","goal"].includes(kind)?d.courses.map(c=>[c.id,c.code+" "+c.semester]):kind==="review"?d.readings.map(r=>[r.id,r.title]):kind==="run"?d.experiments.map(r=>[r.id,r.title]):kind==="decision"?d.courses.map(c=>[c.id,c.code+" "+c.semester]):kind==="milestone"?d.journal.filter(j=>j.kind==="term").map(j=>[j.id,j.fields.title]):undefined;
  function edit(x?:Entry) {
    const inputs:Field[]=[...(choices?[{k:"parent",label:"Link to",type:"select" as const,required:true,options:choices,value:x?.owner}]:[]),
      ...(dated.includes(kind)?[{...date("date","Date"),required:true,value:today,max:undefined}]:[]),...fields[kind]];
    open(<Form title={names[kind]} fields={inputs.map(f=>({...f,value:x?.fields[f.k]??f.value}))}
      check={v=>{
        if(v.end && v.end<(v.start||v.date))return "End date must follow the start.";
        if(v.holidays && v.holidays.split(/[,\s]+/).some(day=>!/^\d{4}-\d\d-\d\d$/.test(day)||day<v.start||day>v.end))return "Use dates inside the semester.";
        if(kind==="attendance" && v.date>today)return "Record attendance after class.";
        if(kind==="decision" && v.status==="Approved" && v.type==="Grade exclusion" && !d.courses.some(c=>c.id===v.parent&&c.grade==="C"&&c.finished))return "Only a completed C can be excluded.";
        if(kind==="run" && !metrics(v.metrics))return "Use a different name for each numeric score.";
        if(v.link && !/^https?:\/\//i.test(v.link) || v.pdf && !/^https?:\/\//i.test(v.pdf))return "Use an http or https link.";
        if(rows.some(r=>r.id!==x?.id && ((kind==="attendance" && r.fields.date===v.date && r.fields.session===v.session) ||
          (["review","run"].includes(kind) && r.owner===v.parent) || (v.doi && r.fields.doi?.toLowerCase()===v.doi.toLowerCase()))))
          return "Already recorded. Edit the existing entry or choose another session.";
      }}
      save={async(w,{parent,...values})=>{
        const id=x?.id??uid();
        const all=await w.all("journal");
        if(all.some(r=>r.id!==id && r.kind===kind && r.owner===(parent||owner) && (single.includes(kind)||kind==="review"||kind==="run"||kind==="attendance"&&r.fields.date===values.date&&r.fields.session===values.session)))throw Error("Already saved");
        await w.put("journal",{id,kind,owner:parent||owner,fields:values});
        if(kind==="milestone") await w.put("dates",{id,title:values.type+" · "+choices?.find(c=>c[0]===parent)?.[1],date:values.date});
      }}
      remove={x && kind!=="term"?{label:"Delete entry",run:async w=>{await w.del("journal",x.id);if(kind==="milestone")await w.del("dates",x.id)}}:undefined}
    />);
  }
  return <details className="record"><summary>{names[kind]} <small>{rows.length || "+"}</small></summary>
    {kind==="term" && <p className="m">Choose the semester when editing a weekly class. Archive it here to pause its schedule.</p>}
    {kind==="decision" && <p className="m">Approved changes appear in the standing review. Your original transcript stays intact.</p>}
    {kind==="profile" && <p className="m">Excused, cancelled and rescheduled sessions are excluded. Attendance points are estimates. Enter them in Marks when confirmed.</p>}
    {rows.slice(0,limit).map(x=>{
      const v=x.fields, label=choices?.find(c=>c[0]===x.owner)?.[1];
      return <div key={x.id} className="entry"><button className="t" onClick={()=>edit(x)}>
        <h3>{[v.date,label,v.title||v.type||v.status||v.faculty||names[kind]].filter(Boolean).join(" · ")}</h3>
        <small className="pre">{fields[kind].filter(f=>v[f.k]&&f.k!=="title").map(f=>f.label+" — "+v[f.k]).join("\n")}</small>
      </button>{[v.link,v.pdf].filter(l=>/^https?:\/\//i.test(l)).map(l=><a key={l} href={l} target="_blank" rel="noreferrer">Open resource</a>)}</div>
    })}
    {rows.length>limit&&<Link onClick={()=>more(limit+30)}>Show more records</Link>}
    {choices && !choices.length?<p className="m">First add {kind==="run"?"a thesis experiment":kind==="review"?"a reading":kind==="milestone"?"a semester":"a course"}.</p>:
    (!single.includes(kind)||!rows.length)&&<Link onClick={()=>edit()}>Add entry</Link>}
    {kind==="meeting" && <Weekly/>}
    {kind==="review" && <Attach/>}
    {kind==="run" && rows.length>0 && <Charts rows={rows}/>}
  </details>;
}

function Charts({rows}:{rows:Entry[]}) {
  const {d,toast}=useApp();
  const runs=rows.map(x=>({name:d.experiments.find(e=>e.id===x.owner)?.title??"Missing experiment",values:metrics(x.fields.metrics||"")??new Map<string,number>()}));
  const keys=[...new Set(runs.flatMap(r=>[...r.values.keys()]))];
  const quote=(s:string)=>'"'+(/^[=+@\-\s]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
  const csv=[["Experiment",...keys].map(quote).join(","),...runs.map(r=>[quote(r.name),...keys.map(k=>r.values.get(k))].join(","))].join("\r\n");
  return <>{keys.map(k=>{
    const scores=runs.map(r=>r.values.get(k)).filter((v):v is number=>v!==undefined);
    const min=Math.min(0,...scores),max=Math.max(0,...scores);
    return <section key={k}><h3>{k}</h3>{runs.filter(r=>r.values.has(k)).map((r,i)=><label key={i}>{r.name} · {r.values.get(k)}<meter style={{width:"100%"}} min={min} max={max||1} value={r.values.get(k)}/></label>)}</section>
  })}<Link onClick={()=>void saveFile("metrics.csv",csv,"text/csv").catch(()=>toast("Could not save metrics"))}>Export scores as CSV</Link></>;
}
export function CourseHub({course:c}:{course:Row<"courses">}) {
  const {d,open,shown}=useApp(), [threshold,setThreshold]=useState(90);
  const m=marks(c), p=d.journal.find(x=>x.kind==="profile"&&x.owner===c.id)?.fields;
  const earned=m.got+Number(p?.bonus||0), adjusted=earned+Number(p?.adjust||0), left=100-m.done;
  const events=d.events.filter(e=>e.owner===c.id && shown(e.kind==="assignment"?"assignments":"exams")).sort(byTime);
  return <div className="card records">
    <h2>{c.semester||"Course overview"}</h2>
    <p>{attendance(d,c.id)}</p>
    <Records kind="attendance" owner={c.id}/>
    <Records kind="profile" owner={c.id}/>
    <details className="record"><summary>Schedule and deadlines</summary>
      {shown("week") && d.slots.filter(s=>s.courseId===c.id).map(s=><Link key={s.id} onClick={()=>open(<SlotForm x={s}/>)}>{DAYS[s.day]} · {clock(s.start)} · {s.place}</Link>)}
      {events.map(e=><Link key={e.id} onClick={()=>open(<EventForm x={e} kind={e.kind==="assignment"?"assignment":"exam"}/>)}>{e.done?"✓ ":""}{e.title} · {e.date}</Link>)}
      {shown("week")&&<Link onClick={()=>open(<SlotForm course={c}/>)}>Add class</Link>}
      {shown("assignments")&&<Link onClick={()=>open(<EventForm course={c} kind="assignment"/>)}>Add assignment</Link>}
      {shown("exams")&&<Link onClick={()=>open(<EventForm course={c} kind="exam"/>)}>Add exam</Link>}
    </details>
    <Records kind="note" owner={c.id}/><Records kind="resource" owner={c.id}/>
    <details className="record"><summary>Grade scenarios</summary>
      <label className="f">Target grade<select value={threshold} onChange={e=>setThreshold(+e.target.value)}>{GRADES.slice(0,-1).map(([g,,n])=><option key={g} value={n}>{g}</option>)}</select></label>
      <p>Before moderation {earned.toFixed(2)} · After {adjusted.toFixed(2)}</p>
      <p>{adjusted>=threshold?"Target reached":adjusted+left<threshold?"Out of reach":Math.ceil(1000*(threshold-adjusted)/left)/10+"% needed on remaining assessments"}</p>
      <small>Includes bonus and moderation from Course details. The main forecast uses original marks.</small>
    </details>
  </div>;
}
function useProgress(){
  const {d}=useApp(), g=d.degree[0];
  if(!g)return ["Set up your degree","Add your course plan"];
  const t=tally(d,g), goal=goalNeeds(d,g);
  const warnings=rules(d,g).filter(r=>r.state==="warn").map(r=>r.title);
  const terms=t.items.filter(i=>i.counted && i.state!=="done").map(i=>i.semester);
  const last=terms.sort((a,b)=> (rank(b)??0)-(rank(a)??0))[0];
  return [(goal.now===null?"":goal.now.toFixed(2)+" / "+g.goal.toFixed(2)+" · ")+goal.head,
    t.done+"/"+t.total+" credits completed · "+(warnings.join(", ")||"Review requirements"),
    t.done===t.total?"Credits complete · confirm clearance":t.left?t.left+" credits still to schedule":terms.every(s=>rank(s)!==null)?"Planned finish "+last:"Add semester names"];
}
export function Brief(){
  const {d,shown,today,now}=useApp(), [goal,checks,finish]=useProgress();
  const classes=d.slots.filter(s=>s.kind==="class"&&s.day===parse(today).getDay()&&inSession(d,s,today)).sort((a,b)=>a.start.localeCompare(b.start));
  const next=classes.find(c=>minutes(c.start)>now);
  const current=d.courses.filter(c=>!c.finished);
  const pending=d.events.filter(e=>!e.done&&e.kind==="assignment"&&shown("assignments")).sort(byTime);
  const focus=[...pending,...d.events.filter(e=>!e.done&&e.kind==="exam"&&shown("exams")&&e.date>=today)].sort(byTime)[0];
  const meeting=d.journal.filter(x=>x.kind==="meeting"&&x.fields.status==="Open"&&x.fields.actions).sort((a,b)=>(b.fields.date||"").localeCompare(a.fields.date||""))[0];
  const step=d.steps.filter(x=>!x.done).sort((a,b)=>a.order-b.order)[0];
  const due=d.bills.reduce((n,b)=>n+bill(b,d.payments).left,0);
  const row=(title:string,body:string,page:string)=><button key={page+title+body} className="row t" onClick={()=>go(page)}><span className="g"><h3>{title}</h3><small>{body}</small></span></button>;
  const urgent=d.journal.filter(({kind,fields:v})=>
      kind==="funding"&&shown("tuition")&&v.status==="Pending"&&v.date<=addDays(today,3)||
      kind==="revision"&&shown("grades")&&v.status!=="Ready"&&v.date<=today||
      kind==="publication"&&shown("thesis")&&v.deadline&&v.deadline<=addDays(today,3)&&v.status!=="Published");
  const risks=shown("grades")?current.filter(c=>/Attend the next|Below target/.test(attendance(d,c.id))||marks(c).message.includes("out of reach")):[];
  return <>
    {(urgent.length>0||risks.length>0)&&<div className="card records"><h2>Needs attention</h2>
      {urgent.slice(0,3).map(x=>row(x.fields.title,x.fields.deadline||x.fields.date,x.kind==="publication"?"workspace":"tools"))}
      {risks.slice(0,3).map(c=>row(c.code,attendance(d,c.id)+" · "+marks(c).message,"course-"+c.id))}
    </div>}
    <details className="card brief"><summary>My day at a glance</summary>
    <List>
    {shown("week")&&row("Today’s classes",classes.map(c=>clock(c.start)+" · "+c.title).join(", ")||"No classes","week")}
    {shown("week")&&next&&row("Next classroom",next.title+" · "+(next.place||"Room not entered"),"week")}
    {shown("assignments")&&row("Pending assignments",pending.length?pending.slice(0,5).map(e=>e.title+" · "+e.date).join(", "):"All clear","assignments")}
    {focus?row("Study next",focus.title+" · "+focus.date,focus.kind==="exam"?"exams":"assignments"):shown("grades")&&row("Study next",current.length?"Review "+current[0].code:"No deadlines scheduled","grades")}
    {shown("grades")&&current.map(c=>row(c.code,attendance(d,c.id)+" · "+marks(c).message,"course-"+c.id))}
    {shown("degree")&&row("CGPA goal",goal,"degree")}
    {shown("thesis")&&row("Supervisor actions",meeting?.fields.actions||"No open actions","workspace")}
    {shown("thesis")&&row("Next thesis step",step?.title||"No pending step","thesis")}
    {shown("tuition")&&row("Tuition outstanding",d.bills.length?"৳"+due.toLocaleString("en-US"):"No bills entered","tuition")}
    {shown("degree")&&row("Degree progress",checks+" · "+finish,"degree")}
    </List>
  </details></>;
}
export function Workspace(){
  const {d,shown}=useApp(), [,checks,finish]=useProgress();
  const finished=d.courses.filter(c=>c.finished), average=cgpa(finished);
  const start=d.journal.filter(x=>x.kind==="standing"&&x.fields.start).map(x=>x.fields.start).sort()[0];
  const limit=start && (Number(start.slice(0,4))+5)+start.slice(4);
  const group=(ks:Kind[])=><div className="card records">{ks.map(k=><Records kind={k} key={k}/>)}</div>;
  return <><Head title="Academic records" back="more"/>
    <div className="col split"><div className="col">
      {shown("grades")&&<List>{d.courses.filter(c=>!c.finished).map(c=><button className="row t" key={c.id} onClick={()=>go("course-"+c.id)}><span className="g"><h3>{c.code}</h3><small>{attendance(d,c.id)}</small></span></button>)}<button className="row" onClick={()=>go("grades")}>Manage courses</button></List>}
      {group(["term","milestone"])}
      {shown("degree")&&<div className="card records"><h2>Degree outlook</h2><p>{checks}</p><p>{finish}</p>
      {d.degree[0] && d.degree[0].program!=="other" && <><p>{average===null?"No final grades":"All graded courses · "+average.toFixed(2)+(average<2.5?" · Below 2.50":"")}</p>
      {limit&&<p>Five years from program start · {limit}</p>}
      <small>Confirm graduation and continuation with BRACU. Estimates assume you pass scheduled courses.</small></>}
      <Link onClick={()=>go("degree")}>Review requirements</Link>
      <Standing/><Records kind="standing"/><Records kind="decision"/></div>}
    </div><div className="col">
      {shown("thesis")&&group(["thesis","meeting","run","dataset","publication"])}
      {shown("reading")&&group(["review"])}
    </div></div></>;
}
