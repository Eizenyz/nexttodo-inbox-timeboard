// One focus session; its clock runs as [start,stop,...,start?] in epoch ms.
// The interval ends, not the number of timer ticks, are the source of truth.
// A completed head remains durable while hidden: reads and midnight never write.
export const MINUTE=60_000, FOCUS=25*MINUTE, BREAK=5*MINUTE, DAY=86_400_000, MAX_TIMER=180*MINUTE, MAX_EXTENDED=360*MINUTE;
export const activeKey="focus:active:v1";
const zone=8*3600_000;
export const bjDay=(at:number)=>new Date(at+zone).toISOString().slice(0,10);
export const midnight=(day:string)=>Date.parse(day+"T00:00:00+08:00");
type StageRef={key:string;day:string;from:string;to:string};
// taskId="free" is an in-memory compatibility sentinel for folder-only activity.
 // Folder sessions store only folderId, never a task identifier or a fake task.
export type Target={taskId:string;stage?:StageRef;folderId?:string};
export const folderFocusKey=(id:string)=>"folder:"+id;
const validFolderId=(id:unknown):id is string=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,90}$/.test(id);
export const folderIdFromKey=(key:string)=>key.startsWith("folder:")&&validFolderId(key.slice(7))?key.slice(7):undefined;
export const focusOwnerKey=(x:{taskId:string;folderId?:string})=>x.folderId?folderFocusKey(x.folderId):x.taskId;
export type Start=Target & {limit?:number;cycle?:Cycle};
export type Routine={name:string;minutes:number;short:number;long:number;rounds:number;tone:number};
export type Cycle=Routine & {step:number};

const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
export const validRoutine=(r:Routine)=>r&&typeof r.name==="string"&&r.name.length<=28&&integer(r.minutes,0,180)&&integer(r.short,1,60)&&integer(r.long,1,60)&&integer(r.rounds,1,12)&&integer(r.tone,0,3);
export const validCycle=(r:Cycle)=>validRoutine(r)&&integer(r.step,1,r.rounds);
export function restMins(r?:Round){
 if(r?.restLength!==undefined)return r.restLength;
 const c=r?.cycle;return c?c.step===c.rounds?c.long:c.short:5;
}
export function hasNext(r:Round|undefined,now:number){
 if(!r?.cycle?.minutes||r.cycle.step>=r.cycle.rounds)return false;
 const v=view(r,now);
 return v.atLimit&&v.mode==="finished"&&!v.clockError;
}
export function following(r:Round):Start{
 const c=r.cycle;
 if(!c||!hasNext(r,Date.now()))throw Error("No next round");
 return {taskId:r.taskId,...(r.stage?{stage:r.stage}:{}),...(r.folderId?{folderId:r.folderId}:{}),limit:c.minutes*MINUTE,cycle:{...c,step:c.step+1}};
}

export type Round=Start & {id:string;rev:string;runs:number[];closed:boolean;restUntil?:number;restLength?:number;natural?:true};
export const timerLimit=(t:Start)=>t.limit??FOCUS;
export const validStartLimit=(n:unknown):n is number=>n===0||typeof n==="number"&&Number.isInteger(n/MINUTE)&&n>=MINUTE&&n<=MAX_TIMER;
const validLimit=(n:unknown):n is number=>n===0||typeof n==="number"&&Number.isInteger(n/MINUTE)&&n>=MINUTE&&n<=MAX_EXTENDED;
export type Action="pause"|"continue"|"finish"|"rest"|"skip"|"seal"|"extend"|`rest:${number}`;
export class FocusConflict extends Error{}
export class ClockChanged extends Error{}
export class ArchiveConflict extends FocusConflict{}
export class ArchiveClosedForExtension extends FocusConflict{}
// Persist completed intervals at their verified end. While the frame is alive, keep
// the displayed clock from receding on wall-clock edits. Across full process restarts
// only persisted intervals are guaranteed. A user clock correction is not more focus.
export function createFocusClock(){
  let latest=-Infinity;
  return (wall=Date.now())=>{
    latest=Math.max(latest,wall);
    return {at:latest,backwards:wall<latest};
  };
}
const clock=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<8e15;
function validTarget(x:Partial<Target>) {
  if(typeof x.taskId!=="string"||!x.taskId||x.taskId.length>200)return false;
  if(x.folderId!==undefined)return x.taskId==="free"&&x.stage===undefined&&validFolderId(x.folderId);
  if(x.taskId.startsWith("folder:"))return false;
  const s=x.stage;
  return s===undefined||!!s&&typeof s.key==="string"&&s.key.length<220&&
    typeof s.day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s.day)&&
    [s.from,s.to].every(v=>typeof v==="string"&&/^\d\d:\d\d$/.test(v));
}
export function decodeFocusRound(value:unknown):Round {
  const raw=value as Round;
  const folder=raw?.folderId;
  if(folder!==undefined&&Object.hasOwn(raw,"taskId"))throw Error("Folder focus cannot also have a task");
  const x=folder===undefined?raw:{...raw,taskId:"free"};
  if(!x||typeof x!=="object"||!validTarget(x)||typeof x.id!=="string"||!/^s-[\w-]{1,90}$/.test(x.id)||
    typeof x.rev!=="string"||typeof x.closed!=="boolean"||!Array.isArray(x.runs)||!x.runs.length||
    (x.closed&&x.runs.length%2)||x.restUntil!==undefined&&(!x.closed||!clock(x.restUntil))||
    x.natural!==undefined&&(x.natural!==true||!x.closed)||x.restLength!==undefined&&(x.restUntil===undefined||!integer(x.restLength,3,20))||
    (x.cycle!==undefined&&!validCycle(x.cycle))||
    (x.limit!==undefined&&!validLimit(x.limit))||
    Object.keys(x).some(k=>!["id","rev","runs","taskId","stage","folderId","closed","restUntil","restLength","natural","limit","cycle"].includes(k)))throw Error("Invalid focus record");
  let elapsed=0,last=0;
  for(let i=0;i<x.runs.length;i++){
    const point=x.runs[i];
    if(!clock(point)||point<last)throw Error("Invalid interval");
    if(i%2)elapsed+=point-last;
    last=point;
  }
  const limit=timerLimit(x);if(limit&&(elapsed>limit||!x.closed&&elapsed>=limit))throw Error("Invalid focus duration");
  return x;
}
export function view(round:Round,now:number){
  const r=round.runs.slice(), limit=timerLimit(round), stopwatch=limit===0;
  let elapsed=0;
  for(let i=0;i+1<r.length;i+=2)elapsed+=r[i+1]-r[i];
  const last=r[r.length-1];
  if(r.length%2){
    const extra=Math.min(stopwatch?Infinity:limit-elapsed,Math.max(0,now-last));
    r.push(last+extra);
    elapsed+=extra;
  }
  const remaining=stopwatch?0:limit-elapsed, atLimit=!stopwatch&&!remaining;
  const done=round.closed||atLimit;
  const rest=Math.max(0,Math.min(restMins(round)*MINUTE,(round.restUntil??0)-now));
  const mode=rest?"rest":done?"finished":round.runs.length%2?"running":"paused";
  return {spans:r,elapsed,remaining,done,mode,rest,limit,stopwatch,atLimit,clockError:now<last} as const;
}
export const canExtend=(old:Round,state:ReturnType<typeof view>)=>state.atLimit&&state.mode==="finished"&&
  old.restUntil===undefined&&!state.clockError&&state.limit+BREAK<=MAX_EXTENDED;
export function change(old:Round,action:Action,now:number,rev:string):Round{
  const state=view(old,now);
  if(state.clockError)throw new ClockChanged();
  const next={...old,rev};
  if(action==="extend"&&canExtend(old,state)){
    // Reopen this same round. Waiting at zero was not focus: resume only now.
    delete next.natural;
    return {...next,limit:state.limit+BREAK,runs:[...state.spans,now],closed:false};
  }
  if(action==="seal"&&!old.closed&&state.atLimit)return {...next,runs:state.spans,closed:true,natural:true};
  if(action==="pause"&&state.mode==="running")return {...next,runs:state.spans};
  if(action==="continue"&&state.mode==="paused")return {...next,runs:[...old.runs,now]};
  if(action==="finish"&&!old.closed)return {...next,runs:state.spans,closed:true};
  if((action==="rest"||/^rest:\d+$/.test(action))&&state.mode==="finished"&&old.restUntil===undefined){
    const custom=action==="rest"?undefined:Number(action.slice(5));
    if(custom!==undefined&&!integer(custom,3,20))throw new FocusConflict();
    return {...next,...(custom===undefined?{}:{restLength:custom}),runs:state.spans,closed:true,restUntil:now+(custom??restMins(old))*MINUTE};
  }
  if(action==="skip"&&state.mode==="rest")return {...next,restUntil:now};
  throw new FocusConflict();
}
export async function readHead():Promise<Round|undefined>{
  const raw=await nt.storage.get(activeKey);
  return raw==null?undefined:decodeFocusRound(raw);
}
const historyPrefix="focus:";
const archiveKey=(r:Round)=>historyPrefix+bjDay(r.runs[r.runs.length-1])+":"+r.id;
export async function checkedHistory(since:string, head?:Round){
  // A paused round can span longer than the selected window. A completion in
  // the window is checked for overlap over all its intervals, including dates
  // before the window. Never pretend to have exact totals when keys fail.
  // Tail confirmation (90 minutes max) can carry an archive across a date boundary.
  since=bjDay(midnight(since)-DAY);
  const keys=(await nt.storage.keys()).filter(k=>/^focus:\d{4}-\d{2}-\d{2}:s-/.test(k)).sort();
  const out:Round[]=[];let unavailable=0;
  const read=async (selection:string[])=>{
    for(let i=0;i<selection.length;i+=16){
      const rows=await Promise.all(selection.slice(i,i+16).map(async key=>{
        try{
          const r=decodeFocusRound(await nt.storage.get(key));
          return r.closed&&key===archiveKey(r)?r:undefined;
        }catch{return undefined}
      }));
      for(const r of rows)if(r)out.push(r);else unavailable++;
    }
  };
  await read(keys.filter(k=>k.slice(6,16)>=since));
  let earliest=since;
  for(const r of head?[...out,head]:out){
    const first=bjDay(r.runs[0]);
    if(first<earliest)earliest=first;
  }
  if(earliest<since)await read(keys.filter(k=>k.slice(6,16)>=earliest&&k.slice(6,16)<since));
  return {records:out,unavailable};
}
function same(a?:Round,b?:Round){
  return !a||!b?a===b:a.rev===b.rev&&a.id===b.id&&focusOwnerKey(a)===focusOwnerKey(b)&&a.closed===b.closed&&
    timerLimit(a)===timerLimit(b)&&a.cycle?.step===b.cycle?.step&&a.restUntil===b.restUntil&&a.restLength===b.restLength&&a.natural===b.natural&&a.stage?.key===b.stage?.key&&a.stage?.day===b.stage?.day&&
    a.stage?.from===b.stage?.from&&a.stage?.to===b.stage?.to&&
    a.runs.length===b.runs.length&&a.runs.every((t,i)=>t===b.runs[i]);
}
// Archive idempotency is about immutable focus facts, not the mutable timer
// revision or when a user started/ended their break. Identical touching runs
// (and empty spans from same-millisecond clicks) have the same meaning.
const durableRuns=(value:number[])=>{
  const out:number[]=[];
  for(let i=0;i+1<value.length;i+=2){
    const a=value[i],b=value[i+1];
    if(a===b)continue;
    if(out.at(-1)===a)out[out.length-1]=b;else out.push(a,b);
  }
  // Keep a start/stop boundary for legitimate zero-time sessions.
  return out.length?out:[value[0],value.at(-1)!];
};
export function sameFocusFact(a:Round,b:Round){
  const ar=durableRuns(a.runs),br=durableRuns(b.runs);
  return a.closed&&b.closed&&a.id===b.id&&focusOwnerKey(a)===focusOwnerKey(b)&&timerLimit(a)===timerLimit(b)&&
    a.stage?.key===b.stage?.key&&a.stage?.day===b.stage?.day&&a.stage?.from===b.stage?.from&&a.stage?.to===b.stage?.to&&
    ar.length===br.length&&ar.every((value,i)=>value===br[i]);
}
async function put(key:string,next:Round){
  const {taskId,...rest}=next;
  const value=next.folderId===undefined?next:rest;
  decodeFocusRound(value);
  let failure:unknown;
  try{await nt.storage.set(key,value)}catch(e){failure=e}
  // A timeout may have followed a successful commit. Never retry blindly.
  const check=await nt.storage.get(key);
  if(check!=null&&same(decodeFocusRound(check),next))return;
  throw failure??new FocusConflict();
}
// nt.storage does not expose atomic compare-and-swap. Serialize in the UI,
// re-read immediately before editing, verify after, and reject stale actions.
// The previous session remains at the head until its archive read-back succeeds.
export async function submit(old:Round|undefined,action:Action|Start,now:number){
  const check=async()=>{if(!same(old,await readHead()))throw new FocusConflict()};
  await check();
  let next:Round;
  if(typeof action==="string"){
    if(!old)throw new FocusConflict();
    next=change(old,action,now,nt.id());
    if(action==="extend"){
      // A failed 'start next round' may already have archived this head.
      // Never create divergent archival facts for that identity by reopening.
      const final={...old,runs:view(old,now).spans,closed:true};
      if((await nt.storage.get(archiveKey(final)))!=null)throw new ArchiveClosedForExtension();
      await check();
    }
  }else{
    if(action.cycle&&!validCycle(action.cycle)||!validTarget(action)||!clock(now)||action.limit!==undefined&&!validStartLimit(action.limit))throw Error("Invalid target or timer duration");
    if(old){
      const state=view(old,now);
      if(state.clockError)throw new ClockChanged();
      if(state.mode!=="finished")throw new FocusConflict();
      const archive={...old,closed:true,runs:state.spans};
      delete archive.restUntil;delete archive.restLength;delete archive.cycle;
      const key=archiveKey(archive);
      const prev=await nt.storage.get(key);
      if(prev==null)await put(key,archive);
      else {
        try{if(!sameFocusFact(decodeFocusRound(prev),archive))throw new ArchiveConflict()}
        catch{throw new ArchiveConflict()}
      }
      await check();
    }
    next={...action,id:"s-"+nt.id(),rev:nt.id(),closed:false,runs:[now]};
  }
  await put(activeKey,next);
  return next;
}
