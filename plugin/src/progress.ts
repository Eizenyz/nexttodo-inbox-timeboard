import { minutes, type Item } from "./data";
import { nativeSpan } from "./native-drag";
import { planMatchesNative } from "./place-mode";
import { onDay, pendingSlot, slotOf, validDay, validPlan, type Plans, type Slot } from "./meta";

export type Stage={key:string;visual:string;aliases:string[];slot:Slot;native:boolean};
export type Mark={key:string;from:string;to:string};
export type DayProgress=Map<string,Mark[]|null>;
const prefix=(day:string)=>"progress:"+day+":";
export const progressKey=(day:string,id:string)=>prefix(day)+encodeURIComponent(id);
export const formatStageTime=(p:Slot|Mark)=>p.from+"–"+p.to;

export function stagesFor(t:Item,day:string,plans:Plans){
  const abs=nativeSpan(t), native=abs?.day===day?abs:undefined;
  const main="native:"+t.id;
  const out:Stage[]=[];
  let combined:Stage|undefined;
  for(const e of onDay(plans,t.id,day)){
    const p=slotOf(e.value);
    if(!p||pendingSlot(p)&&planMatchesNative(t,pendingSlot(p)!))continue;
    const slot={day,from:p.from,to:p.to};
    if(native&&native.from===p.from&&native.to===p.to){
      if(combined){combined.aliases.push(e.key);continue}
      combined={key:main,visual:e.key,aliases:[main,e.key],slot,native:true};
      out.push(combined);
    }else out.push({key:e.key,visual:e.key,aliases:[e.key],slot,native:false});
  }
  if(native&&!combined)out.push({key:main,visual:main,aliases:[main],slot:native,native:true});
  return out.sort((a,b)=>minutes(a.slot.from)-minutes(b.slot.from)||
    minutes(a.slot.to)-minutes(b.slot.to)||a.key.localeCompare(b.key));
}
export const checked=(stage:Stage,marks:Mark[])=>stage.aliases.some(key=>marks.some(m=>m.key===key));
export const doneCount=(stages:Stage[],marks:Mark[])=>stages.filter(s=>checked(s,marks)).length;
export const orphanMarks=(stages:Stage[],marks:Mark[])=>marks.filter(m=>!stages.some(s=>s.aliases.includes(m.key)));

function decodeMarks(raw:unknown,date:string):Mark[]|null{
  if(raw===undefined||raw===null)return [];
  if(!Array.isArray(raw)||raw.length>512)return null;
  const seen=new Set<string>(), out:Mark[]=[];
  for(const m of raw){
    if(!m||typeof m!=="object"||Object.keys(m).length!==3||typeof m.key!=="string"||
      !/^(native|plan|slot):.{1,160}$/.test(m.key)||seen.has(m.key)||!validPlan({day:date,from:m.from,to:m.to}))return null;
    seen.add(m.key);out.push({key:m.key,from:m.from,to:m.to});
  }
  return out.sort((a,b)=>a.key.localeCompare(b.key));
}
export const sameMarks=(a:Mark[]|null,b:Mark[]|null)=>a!==null&&b!==null&&JSON.stringify(a)===JSON.stringify(b);
export async function readTaskProgress(date:string,id:string){
  return decodeMarks(await nt.storage.get(progressKey(date,id)),date);
}
export async function readDayProgress(date:string):Promise<DayProgress>{
  if(!validDay(date))return new Map();
  const start=prefix(date);
  const keys=(await nt.storage.keys()).filter(key=>key.startsWith(start));
  const records:DayProgress=new Map();
  for(let n=0;n<keys.length;n+=24){
    await Promise.all(keys.slice(n,n+24).map(async key=>{
      let id:string;
      try{id=decodeURIComponent(key.slice(start.length))}catch{return}
      if(id&&progressKey(date,id)===key)records.set(id,decodeMarks(await nt.storage.get(key),date));
    }));
  }
  return records;
}
export function markStage(stage:Stage,marks:Mark[],done:boolean){
  const kept=marks.filter(m=>!stage.aliases.includes(m.key));
  if(done)kept.push({key:stage.key,from:stage.slot.from,to:stage.slot.to});
  return kept.sort((a,b)=>a.key.localeCompare(b.key));
}
export async function writeTaskProgress(date:string,id:string,marks:Mark[]){
  if(marks.length>512)throw new Error("too many stage marks");
  const key=progressKey(date,id);
  if(marks.length)await nt.storage.set(key,marks);else await nt.storage.remove(key);
}

export async function priorSegmentMark(id:string,key:string){
  const end=":"+encodeURIComponent(id);
  for(const candidate of await nt.storage.keys()){
    if(!candidate.startsWith("progress:")||!candidate.endsWith(end))continue;
    const date=candidate.slice(9,-end.length);
    if(!validDay(date)||candidate!==progressKey(date,id))continue;
    const marks=await readTaskProgress(date,id);
    if(marks===null||marks.some(m=>m.key===key))return true;
  }
  return false;
}
