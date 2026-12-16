import {MINUTE,validStartLimit,view,type Round} from "./focus";
type Pin={taskId:string;limit:number};
type Milestone={id:string;at:number;text:string};
export type {Pin,Milestone};
const pinKey="focus:pins:v1",restKey="focus:adaptive-rest:v1",marker=(id:string)=>"focus:milestones:v1:"+id;
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v)&&v!=="free";
const plain=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim()===v&&!!v&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const keyOf=(p:Pin)=>p.taskId+":"+p.limit;
const asPins=(raw:unknown):Pin[]|undefined=>Array.isArray(raw)&&raw.length<=5&&raw.every(p=>p&&Object.keys(p).sort().join(",")==="limit,taskId"&&id(p.taskId)&&validStartLimit(p.limit))&&new Set(raw.map(keyOf)).size===raw.length?raw:undefined;
const asMilestones=(raw:unknown):Milestone[]|undefined=>Array.isArray(raw)&&raw.length<=20&&raw.every(m=>m&&Object.keys(m).sort().join(",")==="at,id,text"&&id(m.id)&&Number.isSafeInteger(m.at)&&m.at>0&&plain(m.text,160))&&new Set(raw.map(m=>m.id)).size===raw.length?raw:undefined;
export async function readPins(){
 const r=await nt.storage.get(pinKey);
 const x=r==null?[]:asPins(r);if(!x)throw Error("Invalid pins");
 return x;
}
export async function readMilestones(taskId:string){
 if(!id(taskId))throw Error("Invalid task");
 const r=await nt.storage.get(marker(taskId));
 const x=r==null?[]:asMilestones(r);if(!x)throw Error("Invalid milestones");
 return x;
}
export async function readRestSetting(){const r=await nt.storage.get(restKey);if(r!=null&&typeof r!=="boolean")throw Error("Invalid rest setting");return r===true}
export function suggestBreak(ms:number){
 if(!Number.isSafeInteger(ms)||ms<=0)return;
 return Math.max(3,Math.min(20,Math.ceil(ms/(5*MINUTE))));
}
export function effectiveMs(r:Round,spans?:readonly Round[]){
 return spans?spans.filter(x=>x.id===r.id||x.id==="extra-"+r.id).reduce((sum,x)=>sum+view(x,Math.max(Date.now(),x.runs.at(-1)!)).elapsed,0):view(r,Math.max(Date.now(),r.runs.at(-1)!)).elapsed;
}
const reserv=new Set<string>();
const same=(x:unknown,y:unknown)=>JSON.stringify(x)===JSON.stringify(y);
type RecordValue=Pin[]|Milestone[]|boolean;
async function replace<T extends RecordValue>(key:string,before:T,next:T,read:()=>Promise<T>){
 if(reserv.has(key))return "stale";
 reserv.add(key);
 let sent=false;
 try{
   if(!same(await read(),before))return "stale";
   sent=true;
   try{await nt.storage.set(key,next)}catch{/* confirm readback instead of retry */}
   return same(await read(),next)?"saved":"unconfirmed";
 }catch{return sent?"unconfirmed":"unavailable"}
 finally{reserv.delete(key)}
}
export async function setPin(p:Pin,remove:boolean,before:Pin[]){
 if(!asPins([p]))return "invalid";
 const exists=before.some(x=>keyOf(x)===keyOf(p));
 if(remove===!exists)return "stale";
 const next=remove?before.filter(x=>keyOf(x)!==keyOf(p)):[...before,p];
 if(!asPins(next))return "limit";
 if(!remove&&!(await nt.data()).tasks.some(t=>t.id===p.taskId&&t.done_at===null&&!t.dropped&&t.status!=="done"))return "stale";
 return replace(pinKey,before,next,readPins);
}
export async function addMilestone(taskId:string,raw:string,before:Milestone[],now=Date.now()){
 const text=raw.trim();
 if(!id(taskId)||!plain(text,160))return "invalid";
 if(!(await nt.data()).tasks.some(t=>t.id===taskId&&!t.dropped))return "stale";
 const next=[...before,{id:nt.id(),at:now,text}];
 if(!asMilestones(next))return "limit";
 return replace(marker(taskId),before,next,()=>readMilestones(taskId));
}
export async function dropMilestone(taskId:string,mid:string,before:Milestone[]){
 if(!id(taskId)||!id(mid)||!before.some(m=>m.id===mid))return "invalid";
 return replace(marker(taskId),before,before.filter(m=>m.id!==mid),()=>readMilestones(taskId));
}
export const setRestSetting=(before:boolean,next:boolean)=>replace(restKey,before,next,readRestSetting);
