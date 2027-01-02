import { TABLES,type Data,type Table } from "./model";
import {readBackup,type Writer} from "./store";
// IndexedDB preserves insertion order. Validation may reorder fields.
const canonical=(value:unknown)=>JSON.stringify(value,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)
  ?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export const recordKey=(table:Table,id:string)=>table+"/"+id;
export function compare(local:Data,incoming:Data){
  return TABLES.flatMap(table=>{
    const current=new Map(local[table].map(r=>[r.id,r] as const));
    return incoming[table].flatMap(row=>{
      const old=current.get(row.id);
      return canonical(row)===canonical(old)?[]:[{table,row,old,key:recordKey(table,row.id)}];
    });
  });
}
export async function merge(w:Writer,local:Data,incoming:Data,keys:Set<string>){
  const changes=compare(local,incoming).filter(x=>keys.has(x.key));
  if(changes.length!==keys.size)throw Error("Records changed");
  const result={...local};
  for(const t of TABLES){
    const rows=await w.all(t);
    Object.assign(result,{[t]:rows});
    for(const x of changes.filter(x=>x.table===t)){
      const idx=rows.findIndex(r=>r.id===x.row.id);
      if(canonical(rows[idx])!==canonical(x.old))throw Error("Changed since preview");
      if(idx<0)rows.push(x.row);else rows[idx]=x.row;
    }
  }
  // Validate the combined data before making any writes.
  readBackup(JSON.stringify({app:"UpGrade",version:2,savedAt:"",data:result}));
  for(const {table,row} of changes){
    if(table==="journal" && "fields" in row){
      const parent=({attendance:"courses",profile:"courses",note:"courses",decision:"courses",review:"readings",run:"experiments",milestone:"journal"} as Partial<Record<string,Table>>)[row.kind];
      if(parent&&!result[parent].some(r=>r.id===row.owner))throw Error("Missing parent");
      if(result.journal.some(j=>j.id!==row.id&&j.owner===row.owner&&j.kind===row.kind&&
        (["profile","thesis","review","run"].includes(j.kind)|| (j.kind==="attendance"&&j.fields.date===row.fields.date&&j.fields.session===row.fields.session))))throw Error("Duplicate record");
    }
    if(table==="documents"&&!result.readings.some(x=>x.id===row.id)) throw Error("Missing paper");
    if(table==="slots" && "termId" in row && row.termId && !result.journal.some(j=>j.id===row.termId&&j.kind==="term"))throw Error("Missing semester");
  }
  for(const {table,row} of changes)await w.put(table,row);
}