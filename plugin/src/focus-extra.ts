import {DAY,MINUTE,bjDay,checkedHistory,midnight,readHead,view,focusOwnerKey,type Round} from "./focus";
const prefix="focus:extra:v1:";
const id=/^s-[A-Za-z0-9_-]{1,90}$/;
const token=/^[A-Za-z0-9_-]{1,100}$/;
export const MAX_TAIL=90*MINUTE;
type Tail={v:1;session:string;tip:string;parent:string|null;round:string;end:number|null};
export type TailRow={tip:string;raw:Round;end:number|null};
export type TailBook={rows:Map<string,TailRow>;broken:Set<string>};
const key=(r:Pick<Tail,"session"|"tip">)=>prefix+r.session+":"+r.tip;
const time=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
export const ended=(r:Round)=>r.runs.at(-1)!;
export const natural=(r:Round)=>!!r.closed&&r.natural===true&&id.test(r.id)&&view(r,ended(r)).atLimit;
const fact=(r:Round)=>JSON.stringify([focusOwnerKey(r),r.id,r.stage?[r.stage.key,r.stage.day,r.stage.from,r.stage.to]:null,r.limit??null,r.runs]);
const between=(r:Round,e:unknown)=>time(e)&&e>=ended(r)+1000&&e<=ended(r)+MAX_TAIL;
function decode(k:string,v:unknown):Tail|undefined{
  if(!v||typeof v!=="object")return;
  const x=v as Partial<Tail>;
  if(x.v!==1||typeof x.session!=="string"||!id.test(x.session)||typeof x.tip!=="string"||!token.test(x.tip)||
    !(x.parent===null||typeof x.parent==="string"&&token.test(x.parent)&&x.parent!==x.tip)||
    typeof x.round!=="string"||!x.round||x.round.length>100_000||!(x.end===null||time(x.end))||
    key(x as Tail)!==k||Object.keys(x).sort().join(",")!=="end,parent,round,session,tip,v")return;
  return x as Tail;
}
export async function readTails(records:readonly Round[],allKeys?:readonly string[]):Promise<TailBook>{
  const raw=new Map<string,Round>(),broken=new Set<string>(),rows=new Map<string,TailRow>(),groups=new Map<string,Map<string,Tail>>();
  for(const r of records){
    const a=raw.get(r.id);
    if(a&&(fact(a)!==fact(r)||!natural(r)))broken.add(r.id);
    if(natural(r))raw.set(r.id,r);
  }
  const keys=[...new Set(allKeys??await nt.storage.keys())].filter(k=>k.startsWith(prefix)&&raw.has(k.slice(prefix.length).split(":",1)[0]));
  for(let i=0;i<keys.length;i+=20)await Promise.all(keys.slice(i,i+20).map(async k=>{
    const who=k.slice(prefix.length).split(":",1)[0],r=raw.get(who)!;
    let event:Tail|undefined;
    try{event=decode(k,await nt.storage.get(k))}catch{}
    if(!event||event.round!==fact(r)||(event.end!==null&&!between(r,event.end))){broken.add(who);return}
    const map=groups.get(who)??new Map<string,Tail>();map.set(event.tip,event);groups.set(who,map);
  }));
  for(const [who,g] of groups){
    if(broken.has(who))continue;
    const next=new Map<string|null,Tail>();
    for(const e of g.values()){
      if(next.has(e.parent)||e.parent!==null&&!g.has(e.parent)){broken.add(who);break}
      next.set(e.parent,e);
    }
    let tip=next.get(null),size=0;
    while(tip&&++size<=g.size&&next.has(tip.tip))tip=next.get(tip.tip);
    if(!tip||size!==g.size||broken.has(who)){broken.add(who);continue}
    rows.set(who,{tip:tip.tip,raw:raw.get(who)!,end:tip.end});
  }
  // An ordinary duplicate without tail events is already reported by the ledger.
  const trackIds=new Set(keys.map(k=>k.slice(prefix.length).split(":",1)[0]));
  for(const id of broken)if(!trackIds.has(id))broken.delete(id);
  return {rows,broken};
}
const overlaps=(a:number,b:number,c:number,d:number)=>a<d&&c<b;
function intervalsOverlap(r:Round,a:number,b:number,now:number){
  const s=view(r,now).spans;
  for(let i=0;i<s.length;i+=2)if(overlaps(a,b,s[i],s[i+1]))return true;
  return false;
}
export function extraIntervals<T extends Round>(raw:readonly T[],actual:readonly T[],book:TailBook,trimmed:ReadonlySet<string>,now=Date.now()){
  const candidates=[...book.rows.values()].filter((r):r is TailRow&{end:number}=>r.end!==null&&raw.some(v=>natural(v)&&fact(v)===fact(r.raw)));
  const extra:(Round&{source:"extra"})[]=[],withheld=new Set<string>();
  for(const c of candidates){
    const a=ended(c.raw),b=c.end,who=c.raw.id;
    const actualConflict=trimmed.has(who)||b>now||actual.some(r=>r.id!==who&&
      (!r.closed&&r.runs[0]<b||intervalsOverlap(r,a,b,now)));
    const tailConflict=candidates.some(r=>r.raw.id!==who&&overlaps(a,b,ended(r.raw),r.end));
    if(actualConflict||tailConflict){withheld.add(who);continue}
    extra.push({id:"extra-"+who,rev:c.tip,taskId:c.raw.taskId,stage:c.raw.stage,...(c.raw.folderId?{folderId:c.raw.folderId}:{}),closed:true,limit:0,runs:[a,b],source:"extra"});
  }
  return {extra,withheld};
}
let busy=false;
export async function saveTail(r:Round,end:number|null,expected?:string,now=Date.now()){
  if(busy||!natural(r)||end!==null&&(!between(r,end)||end>now))return "invalid";
  busy=true;
  let attempted=false;
  const check=async()=>{
    const head=await readHead(),since=bjDay(midnight(bjDay(ended(r)))-DAY);
    const {readManual}=await import("./focus-backfill");
    const {readCorrections}=await import("./focus-correction");
    const [h,manual]=await Promise.all([checkedHistory(since,head),readManual()]);
    if(h.unavailable||manual.unavailable||manual.conflicts)return;
    const all=[...h.records,...manual.rounds,...(head?[head]:[])];
    const corrections=await readCorrections(all);
    if(corrections.partial&&end!==null)return;
    const tails=corrections.tails;
    const copies=all.filter(x=>x.id===r.id);
    if(!copies.length||copies.some(x=>!natural(x)||fact(x)!==fact(r))||tails.broken.has(r.id))return;
    if(end!==null){
      // An older ended round cannot be extended once any new timer has started.
      if(!head||head.id!==r.id||head.restUntil!==undefined||corrections.rows.get(r.id)?.end!==undefined)return;
      if(all.some(x=>x.id!==r.id&&intervalsOverlap(x,ended(r),end,now)))return;
      if([...tails.rows.values()].some(x=>x.raw.id!==r.id&&x.end!==null&&overlaps(ended(r),end,ended(x.raw),x.end)))return;
    }
    return tails;
  };
  try{
    const b=await check(), existing=b?.rows.get(r.id);
    if(!b||existing?.tip!==expected||end===null&&existing?.end==null||end!==null&&existing?.end!=null)return "stale";
    const e:Tail={v:1,session:r.id,tip:nt.id(),parent:expected??null,round:fact(r),end},k=key(e);
    if(!token.test(e.tip)||(await nt.storage.get(k))!=null)return "stale";
    const fresh=await check();
    if(!fresh||fresh.rows.get(r.id)?.tip!==expected)return "stale";
    attempted=true;
    try{await nt.storage.set(k,e)}catch{/* confirm readback */}
    const saved=decode(k,await nt.storage.get(k));
    const reading=await readTails([r]),observed=reading.rows.get(r.id);
    return saved&&observed?.tip===e.tip&&observed.end===end?"saved":"unconfirmed";
  }catch{return attempted?"unconfirmed":"unavailable"}
  finally{busy=false}
}
export async function canReopen29(r:Round){
  const t=await readTails([r]);
  return !t.broken.has(r.id)&&t.rows.get(r.id)?.end==null;
}
