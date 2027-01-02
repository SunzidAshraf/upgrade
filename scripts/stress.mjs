import {preview} from 'vite';
import {chromium} from '@playwright/test';
const server=await preview({preview:{host:'127.0.0.1',port:4198,strictPort:true}});
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 await p.goto("http://127.0.0.1:4198/");
 await p.getByText("Try it with made-up data").click();
 await p.getByText("My day at a glance").waitFor();
 await p.evaluate(async()=>{
 const db=await new Promise(resolve=>{const r=indexedDB.open("upgrade-demo");r.onsuccess=()=>resolve(r.result)});
 const specs={courses:100,tasks:10000,events:7000,journal:15000,papers:500,readings:2000,experiments:5000,payments:500};
 const tx=db.transaction(Object.keys(specs),"readwrite");
 for(const [t,count] of Object.entries(specs)){
 const table=tx.objectStore(t),r=table.openCursor();
 r.onsuccess=()=>{
 const first=r.result?.value||{};
 for(let i=0;i<count;i++){
 const id="bench"+i,date="2024-01-01",title="Synthetic "+i;
 let row={...first,id,title,date};
 if(t==="journal")row={id,owner:"bench"+i%100,kind:i<5000?"attendance":"note",fields:{date,status:"Present",title}};
 if(t==="courses")Object.assign(row,{code:"S"+i,semester:["Spring","Summer","Fall"][i%3]+" "+(2021+Math.floor(i%15/3)),finished:i>2});
 if(t==="tasks")Object.assign(row,{done:true});
 if(t==="events")Object.assign(row,{kind:i<2000?"assignment":"exam",done:true});
 table.put(row);
 }}}
 await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject});
 db.close();
 });
 const results=[];
 for(let i=0;i<3;i++){
 const start=performance.now();
 await p.reload();
 await p.getByText("My day at a glance").waitFor();
 const ready=performance.now();
 await p.evaluate(()=>{location.hash="more"});
 await p.getByRole("heading",{name:"More",exact:true}).waitFor();
 results.push([Math.round(ready-start),Math.round(performance.now()-ready)]);
 await p.evaluate(()=>{location.hash="today"});
 await p.getByText("My day at a glance").waitFor();
 }
 console.log("Chrome reload to Today / More navigation (ms)",results);
}finally{await browser.close();await server.close()}
