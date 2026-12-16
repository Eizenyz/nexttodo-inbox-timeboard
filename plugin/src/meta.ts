import {dateOf, minutes, time} from "./data";

// Keep the old date/slot in its original key. Each extra block owns its own key.
export type Slot={day:string;from:string;to:string};
// Only a verified past-only rejection can set past. pending records one attempt
// while retaining the visible coordinates of its original plugin plan.
export type Plan=string|(Slot & {past?:true;pending?:Slot});
export const bare=(p:Plan):Plan=>typeof p==="string"?p:{day:p.day,from:p.from,to:p.to};
export const pastSlot=(p:Plan|undefined)=>typeof p==="object"&&p.past===true?p:undefined;
export const pendingSlot=(p:Plan|undefined)=>typeof p==="object"?p.pending:undefined;
export type Entry={key:string;value:Plan};
export type Plans=Map<string,Entry[]>;
export const planKey=(id:string)=>"plan:"+id;
export const newSlotKey=(id:string)=>`slot:${id}:${nt.id()}`;
export function taskForKey(key:string){
  if(key.startsWith("plan:"))return key.slice(5);
  return /^slot:([^:]+):[^:]+$/.exec(key)?.[1];
}
export const entries=(plans:Plans,id:string)=>plans.get(id)??[];
export const entryByKey=(plans:Plans,id:string,key:string)=>entries(plans,id).find(p=>p.key===key);
export const onDay=(plans:Plans,id:string,day:string)=>entries(plans,id).filter(p=>planDay(p.value)===day);
export const dated=(plans:Plans,id:string,day:string)=>onDay(plans,id,day).find(p=>typeof p.value==="string");
export function preferred(plans:Plans,id:string,day:string){
  const local=onDay(plans,id,day);
  return local.find(p=>slotOf(p.value))??local[0]??entries(plans,id)[0];
}
// A new date selection doesn't pull an existing timed block away from its day.
export const loose=(plans:Plans,id:string)=>entries(plans,id).filter(p=>typeof p.value==="string");
export function freeKey(plans:Plans,id:string){
  return entries(plans,id).some(p=>p.key===planKey(id))?newSlotKey(id):planKey(id);
}
export function ordered(a:Entry,b:Entry){
  return planDay(a.value)!.localeCompare(planDay(b.value)!)||
    (slotOf(a.value)?.from??"").localeCompare(slotOf(b.value)?.from??"")||a.key.localeCompare(b.key);
}

export const planDay=(p:Plan|undefined)=>typeof p==="string"?p:p?.day;
export const slotOf=(p:Plan|undefined)=>typeof p==="object"?p:undefined;
export const validDay=(d:unknown):d is string=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dateOf(new Date(d+"T12:00:00"))===d;
const clock=(v:unknown):v is string=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function hasSlot(value:unknown):value is Slot {
  if(value===null||typeof value!=="object"||Array.isArray(value))return false;
  const {day,from,to}=value as Record<string,unknown>;
  return validDay(day)&&clock(from)&&(clock(to)||to==="24:00")&&from<to;
}
export function validPlan(value:unknown):value is Plan {
  if(validDay(value))return true;
  if(!hasSlot(value))return false;
  const keys=Object.keys(value), v=value as Slot & {past?:unknown;pending?:unknown};
  if(keys.some(k=>!["day","from","to","past","pending"].includes(k)))return false;
  if(keys.length===3)return true;
  if(keys.length!==4)return false;
  if(keys.includes("past"))return v.past===true;
  return hasSlot(v.pending)&&Object.keys(v.pending).length===3&&v.pending.to!=="24:00";
}
export function sameTime(a:Plan|undefined,b:Plan|undefined){
  if(typeof a!=="object"||typeof b!=="object")return a===b;
  return a.day===b.day&&a.from===b.from&&a.to===b.to;
}
// Compare fields, not object references, native timestamps or JSON key order.
// Unrecognised future metadata is never treated as an empty key.
export function matches(value:unknown,p:Plan|undefined){
  if(p===undefined)return value===undefined||value===null;
  if(typeof p==="string")return value===p;
  return validPlan(value)&&typeof value==="object"&&sameTime(value,p)&&value.past===p.past&&sameTime(value.pending,p.pending);
}
export function duration(p:Plan|undefined){
  const slot=slotOf(p);
  return slot?minutes(slot.to)-minutes(slot.from):30;
}
export const slotAt=(day:string,at:number,length:number):Slot=>({day,from:time(at),to:time(Math.min(1440,at+length))});