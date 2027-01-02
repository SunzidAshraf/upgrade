import {test,expect} from "vitest";
import {weighted,metrics,occurrences,attendance} from "./academic";
import {emptyData, Backup} from "./model";
test("best two scores scale to the category weight",()=>{
  expect(weighted("12, 18, 20",20,2,10)).toBe(9.5);
  expect(weighted("12,21",20,1,10)).toBeNull();
  expect(weighted("1,",10,2,5)).toBeNull();
});
test("the five weighted components total 84",()=>{
  expect([[18,20,10],[45,50,10],[42,50,25],[85,100,20],[80,100,35]].reduce((sum,[s,m,w])=>sum+weighted(String(s),m,0,w)!,0)).toBe(84);
});
test("class occurrences skip holidays and respect archive",()=>{
  const d=emptyData(),s={id:"s",title:"Math",termId:"t",day:1,start:"10:00",end:"11:00",place:"",kind:"class" as const};
  d.journal.push({id:"t",owner:"",kind:"term",fields:{start:"2027-02-08",end:"2027-02-22",holidays:"2027-02-15"}});
  expect(occurrences(d,s,"2027-02-01","2027-03-01")).toEqual(["2027-02-08","2027-02-22"]);
  d.journal[0].fields.status="Archived";
  expect(occurrences(d,s,"2027-02-01","2027-03-01")).toEqual([]);
});
test("excused sessions do not change recovery count",()=>{
  const d=emptyData();
  d.journal.push({id:"p",owner:"c",kind:"profile",fields:{target:"80"}});
  for(const status of ["Present","Excused","Absent"])d.journal.push({id:status,owner:"c",kind:"attendance",fields:{status}});
  expect(attendance(d,"c")).toContain("Attend the next 3");
  const b=Backup.parse({app:"UpGrade",version:2,savedAt:"",data:d});
  expect(b.data.journal).toEqual(d.journal);
});
test("named metrics reject duplicates",()=>{
  expect(metrics("F1=92, Accuracy=94")?.get("F1")).toBe(92);
  expect(metrics("A=0,A=1")).toBeNull();
});
import {seal,unseal} from "./vault";
test("encrypted backup round trip and incorrect password",async()=>{
  const text=JSON.stringify({title:"Private meeting notes"});
  const copy=await seal(text,"test passphrase only");
  expect(copy).not.toContain("Private meeting notes");
  expect(await unseal(copy,"test passphrase only")).toBe(text);
  await expect(unseal(copy,"another test password")).rejects.toThrow();
});

import "fake-indexeddb/auto";
import {Store} from "./store";
import {compare,merge} from "./merge";
test("manual transfer keeps unchecked changes and rejects stale choices",async()=>{
  const s=new Store("personal");
  await s.start();
  const local=await s.read(), file=structuredClone(local);
  const copy=structuredClone(local);
  copy.settings[0]=Object.fromEntries(Object.entries(copy.settings[0]).reverse()) as typeof copy.settings[0];
  expect(compare(local,copy)).toHaveLength(0);
  file.tasks.push({id:"a",title:"Study",date:"2027-03-02",done:false,paperId:""});
  file.settings[0].theme="dark";
  expect(compare(local,file)).toHaveLength(2);
  const undo=await s.change(w=>merge(w,local,file,new Set(["tasks/a"])));
  expect((await s.read()).settings[0].theme).toBe(local.settings[0].theme);
  expect((await s.read()).tasks).toEqual(file.tasks);
  await expect(s.change(w=>merge(w,local,file,new Set(["tasks/a"])))).rejects.toThrow();
  await undo();
  expect(await s.read()).toEqual(local);
  s.db.close();
});

test("recently deleted restores a batch without overwriting existing rows",async()=>{
 const s=new Store("demo");await s.start();
 const original=await s.read();
 await s.change(w=>w.del("tasks",original.tasks[0].id));
 const key=(await s.db.table("recovery").where("id").startsWith("trash-").last()).id;
 await s.recoverDeleted(key);
 expect(await s.read()).toEqual(original);
 expect((await s.read(true)).experiments).toEqual([]);
 s.db.close();
});

import {academicDates} from "./calendar";
test("academic import skips timed, recurring and duplicate entries",()=>{
 const block="BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270105\r\nSUMMARY:Advising\r\nEND:VEVENT\r\n";
 expect(academicDates(block+block+block.replace("20270105","20270106T120000")+block.replace("SUMMARY","RRULE:FREQ=WEEKLY\nSUMMARY"))).toEqual([{title:"Advising",date:"2027-01-05"}]);
});
