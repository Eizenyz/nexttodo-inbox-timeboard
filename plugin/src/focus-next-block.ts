import {allowSlot} from "./calendar-gaps2911";
import {Board,dayIntervals,minutes,time} from "./data";
import {bjDay,midnight,MINUTE,DAY,type Round,type Target} from "./focus";
import {currentEntries,readComparisonPlans} from "./plans";
import {newSlotKey,matches,slotOf,sameTime,validPlan,type Plans,type Slot} from "./meta";
import {getResume} from "./focus-notes";

export type Offered={target:Target;title:string};
export function currentBlocks(b:Board,p:Plans,now:number):Offered[]{
  const day=bjDay(now),minute=(now-midnight(day))/MINUTE;
  return dayIntervals(b.tasks.values(),day,p)
    .filter(row=>row.start<=minute&&minute<row.end&&row.start>=0&&row.end<=1440&&!b.reason(row.t)&&!b.pending(row.t.id)&&row.t.status==="ready")
    .map(r=>({target:{taskId:r.t.id,stage:{key:r.key,day,from:time(r.start),to:time(r.end)}},title:r.t.title}));
}
export const equalOffer=(a:Target,b:Target)=>a.taskId===b.taskId&&a.stage?.key===b.stage?.key&&a.stage?.day===b.stage?.day&&a.stage?.from===b.stage?.from&&a.stage?.to===b.stage?.to;
export async function rereadBlocks(now:number){
  const b=new Board(await nt.data()),p=await readComparisonPlans(b);
  if(p.unavailable)throw Error("Plan unavailable");
  return currentBlocks(b,p.plans,now);
}
export async function resumeNote(id:string){
  try{const r=await getResume(id);return r.unavailable||r.conflict?undefined:r.row?.text}
  catch{return undefined}
}
export const defaultSlot=(now:number)=>{
  const rounded=(Math.floor(now/(15*MINUTE))+1)*15*MINUTE,
    day=bjDay(rounded),start=(rounded-midnight(day))/MINUTE;
  if(start>=1440-30)return {day:bjDay(rounded+DAY),from:"09:00",to:"09:30"};
  return {day,from:time(start),to:time(start+30)};
};
let writing=false;
export async function addFollowup(round:Round,slot:Slot,now=Date.now()){
  if(writing||!round.closed||round.taskId==="free"||!validPlan(slot)||slot.to==="24:00"||
     midnight(slot.day)+minutes(slot.from)*MINUTE<now||
     midnight(slot.day)+minutes(slot.from)*MINUTE<=round.runs.at(-1)!)return "ineligible";
  const id=round.taskId;
  const verify=async()=>{
    const board=new Board(await nt.data()),task=board.tasks.get(id);
    if(!task||board.reason(task))return false;
    if(task.start===slot.day&&task.start_time&&(task.start_time===slot.from||task.due?.date===slot.day&&task.due.time&&task.start_time<slot.to&&slot.from<task.due.time))return false;
    const entries=await currentEntries(id);
    return !entries.some(({value})=>{const p=slotOf(value);return p?.day===slot.day&&p.from<slot.to&&slot.from<p.to});
  };
  writing=true;
  let attempted=false;
  try{
    if(!await verify())return "stale";
    if(!await allowSlot(slot))return "stale";
    const key=newSlotKey(id);
    if(!matches(await nt.storage.get(key),undefined)||!await verify())return "stale";
    attempted=true;
    try{await nt.storage.set(key,slot)}catch{/* Verify before reporting. */}
    const value=await nt.storage.get(key);
    if(!matches(value,slot))return "unconfirmed";
    const entries=await currentEntries(id);
    const same=entries.filter(({value})=>{const p=slotOf(value);return p?.day===slot.day&&p.from<slot.to&&slot.from<p.to});
    return same.length===1&&same[0].key===key&&sameTime(same[0].value,slot)?"saved":"unconfirmed";
  }catch{return attempted?"unconfirmed":"unavailable"}
  finally{writing=false}
}
