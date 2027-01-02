import { addDays, parse } from "./dates";
import type { Data, Row } from "./model";

export function inSession(d: Data, slot: Row<"slots">, date: string) {
  if(slot.once && slot.once!==date)return false;
  if(slot.skip?.split(/[,\s]+/).includes(date))return false;
  if (!slot.termId) return true;
  const t = d.journal.find(x => x.kind === "term" && x.id === slot.termId)?.fields;
  return !!t && t.status !== "Archived" && date >= t.start && date <= t.end &&
    !t.holidays?.split(/[,\s]+/).includes(date);
}
export function occurrences(d: Data, slot: Row<"slots">, start: string, end: string) {
  const result: string[] = [];
  for (let date = addDays(start,(slot.day - parse(start).getDay()+7)%7); date <= end; date=addDays(date,7))
    if (inSession(d,slot,date)) result.push(date);
  return result;
}
export function attendance(d: Data, id: string) {
  const entries = d.journal.filter(x => x.owner === id);
  const policy = entries.find(x => x.kind === "profile")?.fields;
  const statuses = entries.filter(x => x.kind === "attendance").map(x=>x.fields.status);
  const present = statuses.filter(s=>s==="Present" || (s==="Late" && policy?.late !== "Absent")).length;
  const held = statuses.filter(s=>["Present","Late","Absent"].includes(s)).length;
  const target = Number(policy?.target);
  if (!held) return "No attendance recorded";
  const rate = 100*present/held;
  const margin = target*held - 100*present;
  const advice = !target ? "" : margin <= 0 ? Math.floor(-margin/target)+" more can be missed"
    : target===100 ? "Below target" : "Attend the next "+Math.ceil(margin/(100-target))+" to recover";
  return [present+"/"+held+" attended ("+rate.toFixed(1)+"%)", advice,
    policy?.weight && (rate*Number(policy.weight)/100).toFixed(2)+" / "+policy.weight+" proportional marks"].filter(Boolean).join(" · ");
}
export function weighted(raw:string, maximum:number, best:number, weight:number) {
  const scores = raw.split(",").map(x=>x.trim());
  if (!scores.every(x=>x && Number.isFinite(+x) && +x>=0 && +x<=maximum) || !(maximum>0)) return null;
  const n = best || scores.length;
  if (!Number.isInteger(n) || n<1 || n>scores.length) return null;
  const sum = scores.map(Number).sort((a,b)=>b-a).slice(0,n).reduce((a,b)=>a+b,0);
  return Math.round(weight*(sum/n/maximum)*1e6)/1e6;
}
export function metrics(raw:string) {
  const values = new Map<string,number>();
  for (const pair of raw.split(/[,\n]/)) {
    const [key,value,...extra] = pair.split("=").map(x=>x.trim());
    if (!key || !value || !Number.isFinite(+value) || extra.length || values.has(key)) return null;
    values.set(key,+value);
  }
  return values;
}
