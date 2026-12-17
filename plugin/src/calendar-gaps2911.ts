import {Board,dayIntervals,dateOf,minutes,time,plus} from "./data";
import {pendingSlot,validDay,type Slot} from "./meta";
import {readComparisonPlans} from "./plans";
import {union,intersection} from "./focus-calendar";
export type Busy={a:number;b:number;id:string;key:string;title:string};
type Span={a:number;b:number};
export const workKey="schedule2:work";
export type Work={hours:Span[];buffer:number};
export const defaults:Work={hours:[{a:540,b:720},{a:840,b:1050},{a:1140,b:1380}],buffer:10};
export function validGapMinutes(n:number){return Number.isSafeInteger(n)&&n>=1&&n<=1440}
export function validWork(w:Work){
 return !!w&&Array.isArray(w.hours)&&w.hours.length>0&&w.hours.length<=6&&w.hours.every((s,i)=>s&&Number.isInteger(s.a)&&Number.isInteger(s.b)&&s.a>=0&&s.a<s.b&&s.b<=1440&&(!i||s.a>=w.hours[i-1].b))&&Number.isInteger(w.buffer)&&w.buffer>=0&&w.buffer<=120;
}
export async function work(){
 const data=await nt.storage.get(workKey) as Work|undefined;
 if(data==null)return defaults;
 if(!validWork(data))throw Error("Invalid working hours");return data;
}
export async function occupied(b:Board,day:string,existing?:Awaited<ReturnType<typeof readComparisonPlans>>):Promise<Busy[]>{
 const src=existing??await readComparisonPlans(b);
 if(src.unavailable)throw Error("Schedule incomplete");
 const ranges:Busy[]=dayIntervals(b.tasks.values(),day,src.plans).map(p=>({a:p.start,b:p.end,id:p.t.id,title:p.t.title,key:p.key}));
 for(const [id,list] of src.plans)for(const {value,key} of list){
   const pending=pendingSlot(value);
   if(pending?.day===day)ranges.push({a:minutes(pending.from),b:minutes(pending.to),id,key,title:b.tasks.get(id)?.title??"?"});
 }
 // Only adjacent, timed intervals of at most 12 hours can imply a night booking.
 for(const t of b.tasks.values()){
   if(!t.start||!t.start_time||!t.due?.time||t.due.date!==plus(t.start,1))continue;
   const a=minutes(t.start_time),end=minutes(t.due.time);
   if(1440+end-a>720)continue;
   if(day===t.start||day===t.due.date)ranges.push({a:day===t.start?a:0,b:day===t.start?1440:end,id:t.id,key:"night:"+t.id,title:t.title});
 }
 return ranges.filter(x=>Number.isSafeInteger(x.a)&&Number.isSafeInteger(x.b)&&x.a>=0&&x.b<=1440&&x.a<x.b).sort((a,b)=>a.a-b.a||a.b-b.b);
}
function startOn(day:string,now:Date){
 const today=dateOf(now);
 if(!validDay(day)||day<today)return 1440;
 if(day!==today)return 0;
 return now.getHours()*60+now.getMinutes()+Number(now.getSeconds()>0||now.getMilliseconds()>0);
}
const total=(list:Span[])=>list.reduce((n,s)=>n+s.b-s.a,0);
export function capacity(blocks:Span[],w:Work){
 const merged=union(blocks),load=total(blocks),active=total(merged),inside=intersection(merged,w.hours);
 const withBuffer=union(merged.map(x=>({a:x.a-w.buffer,b:x.b+w.buffer})));
 const budget=total(w.hours);
 return {load,budget,overlap:load-active,outside:active-inside,free:budget-intersection(withBuffer,w.hours)};
}
export function suggest(day:string,length:number,now:number,busy:Span[],w:Work){
 const used=union(busy.map(p=>({a:p.a-w.buffer,b:p.b+w.buffer})));
 const picks:Slot[]=[],more:Slot[]=[];
 for(const window of w.hours){
   let at=Math.max(window.a,now);
   for(const block of [...used,{a:window.b,b:window.b}]){
     const end=Math.min(window.b,block.a);
     if(at+length<=end){
       picks.push({day,from:time(at),to:time(at+length)});
       const next=at+length+w.buffer;
       if(next+length<=end)more.push({day,from:time(next),to:time(next+length)});
     }
     at=Math.max(at,block.b);
     if(at>=window.b)break;
   }
 }
 return [...picks,...more].slice(0,3);
}
export async function freeTimes(b:Board,day:string,length:number,clock=()=>new Date()):Promise<Slot[]>{
 if(!validGapMinutes(length)||!validDay(day))return [];
 const [slots,w]=await Promise.all([occupied(b,day),work()]);
 return suggest(day,length,startOn(day,clock()),slots,w);
}
export async function stillFree(b:Board,slot:Slot,clock=()=>new Date()){
 const a=minutes(slot.from),e=minutes(slot.to);
 const [busy,w]=await Promise.all([occupied(b,slot.day),work()]);
 return validGapMinutes(e-a)&&a>=startOn(slot.day,clock())&&w.hours.some(s=>s.a<=a&&s.b>=e)&&busy.every(x=>e+w.buffer<=x.a||a>=x.b+w.buffer);
}
export async function allowSlot(slot:Slot,skip?:string){
 const find=async()=>{
   const b=new Board(await nt.data());
   return (await occupied(b,slot.day)).filter(s=>s.key!==skip&&s.a<minutes(slot.to)&&s.b>minutes(slot.from));
 };
 const clashes=await find();
 if(!clashes.length)return true;
 if(!await nt.ui.confirm("此时已有安排，仍要重叠排程吗？\n"+clashes.slice(0,4).map(s=>time(s.a)+"–"+time(s.b)+"  "+s.title).join("\n")))return false;
 const signature=(l:Busy[])=>JSON.stringify(l.map(s=>[s.key,s.a,s.b]).sort());
 return signature(clashes)===signature(await find());
}

