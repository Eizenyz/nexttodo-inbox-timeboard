import {bjDay,checkedHistory,midnight,readHead,type Round} from "./focus";
import {activeSpans,type LedgerRound} from "./ledger";
import {applyExclusions,readExclusions} from "./focus-exclusion";
import {readCorrections,projectCorrections} from "./focus-correction";

export type ManualDraft={day:string;from:string;to:string;taskId?:string};
type Draft=ManualDraft & {taskId:string};
type Action="add"|"edit"|"remove"|"undo";
type Event={v:1;id:string;tip:string;parent:string|null;kind:Action;at:number;draft:Draft|null};
export type ManualRecord={id:string;tip:string;day:string;lastDraft:ManualDraft;draft:ManualDraft|null;kind:Action;canUndo:boolean;editedAt:number};
export type ManualBook={records:ManualRecord[];rounds:LedgerRound[];unavailable:number;conflicts:number};
export type ManualResult={kind:"saved"|"invalid"|"overlap"|"stale"|"unavailable"|"unconfirmed";id?:string;tip?:string;overlapMs?:number};
type Expected=Pick<ManualRecord,"id"|"tip">;
type History={head?:Round;records:Round[];overlay:string;corrections:string};
const prefix="focus:manual:v1:";
const pattern=/^m-[A-Za-z0-9_-]{1,100}$/;
const tipPattern=/^[A-Za-z0-9_-]{1,100}$/;
const ordinaryTime=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const validAt=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<8e15;
const keyFor=(id:string,tip:string)=>prefix+id+":"+tip;
const eq=(a:Draft|null,b:Draft|null)=>a===null||b===null?a===b:a.day===b.day&&a.from===b.from&&a.to===b.to&&a.taskId===b.taskId;
function interval(d:ManualDraft):[number,number]|undefined {
  if(!d||typeof d.day!=="string"||!/^\d{4}-\d\d-\d\d$/.test(d.day)||d.day<"1900-01-01"||
    typeof d.from!=="string"||typeof d.to!=="string"||
    !ordinaryTime.test(d.from)||!(ordinaryTime.test(d.to)||d.to==="24:00")||d.from>=d.to)return;
  const base=midnight(d.day);
  if(!Number.isFinite(base)||bjDay(base)!==d.day)return;
  const value=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
  return [base+value(d.from)*60000, base+value(d.to)*60000];
}
function normal(d:ManualDraft,at:number):Draft|undefined {
  const times=interval(d),who=d?.taskId;
  if(!times||times[1]>at||who!==undefined&&(typeof who!=="string"||who.length>200||who.length>0&&who.trim()!==who))return;
  return {day:d.day,from:d.from,to:d.to,taskId:who||"free"};
}
function decode(key:string,value:unknown):Event|undefined {
  if(!value||typeof value!=="object"||Array.isArray(value))return;
  const e=value as Partial<Event>;
  if(e.v!==1||typeof e.id!=="string"||!pattern.test(e.id)||typeof e.tip!=="string"||!tipPattern.test(e.tip)||key!==keyFor(e.id,e.tip)||
    !(e.parent===null||typeof e.parent==="string"&&tipPattern.test(e.parent)&&e.parent!==e.tip)||!validAt(e.at)||
    !["add","edit","remove","undo"].includes(e.kind??"")||Object.keys(e).sort().join(",")!=="at,draft,id,kind,parent,tip,v")return;
  if(e.draft!==null){
    if(!e.draft||typeof e.draft!=="object"||typeof e.draft.taskId!=="string"||!e.draft.taskId||
      Object.keys(e.draft).sort().join(",")!=="day,from,taskId,to"||!normal(e.draft,e.at))return;
  }
  return e as Event;
}
type Scan={book:ManualBook;current:Map<string,Event>;group:Map<string,Map<string,Event>>};
async function scan():Promise<Scan> {
  const keys=(await nt.storage.keys()).filter(k=>k.startsWith(prefix)).sort();
  const group=new Map<string,Map<string,Event>>(), broken=new Set<string>();
  let unavailable=0,conflicts=0;
  for(let i=0;i<keys.length;i+=16)await Promise.all(keys.slice(i,i+16).map(async key=>{
    const candidate=key.slice(prefix.length).split(":")[0];
    let e:Event|undefined;
    try{e=decode(key,await nt.storage.get(key))}catch{/* Keep an unreadable trail out of totals. */}
    if(!e){unavailable++;if(pattern.test(candidate))broken.add(candidate);return}
    let all=group.get(e.id);if(!all){all=new Map();group.set(e.id,all)}
    all.set(e.tip,e);
  }));
  const records:ManualRecord[]=[],rounds:LedgerRound[]=[];
  const current=new Map<string,Event>();
  for(const [id,all] of group){
    if(broken.has(id))continue;
    let tip:Event|undefined, root:Event|undefined;
    const children=new Map<string,Event>();
    let valid=true;
    for(const e of all.values()){
      const p=e.parent===null?undefined:all.get(e.parent);
      if(e.parent===null){
        if(root||e.kind!=="add"||!e.draft){valid=false;break}
        root=e;continue;
      }
      if(!p||e.at<p.at||children.has(p.tip)||e.kind==="add"){valid=false;break}
      const before=p.parent===null?null:all.get(p.parent)?.draft;
      if(e.kind==="edit"&&(!p.draft||!e.draft||eq(p.draft,e.draft))||
        e.kind==="remove"&&(!p.draft||e.draft!==null)||
        e.kind==="undo"&&(p.kind==="undo"||before===undefined||!eq(before,e.draft))){valid=false;break}
      children.set(p.tip,e);
    }
    // Never choose a last writer for a fork or detach a missing ancestor.
    let n=0;
    if(valid&&root){tip=root;while(n++<all.size&&children.has(tip.tip))tip=children.get(tip.tip)!}
    if(!valid||!tip||n!==all.size){conflicts++;continue}
    const last=tip.draft??(tip.parent===null?null:all.get(tip.parent)?.draft);
    if(!last){conflicts++;continue}
    current.set(id,tip);
    records.push({id,tip:tip.tip,day:last.day,lastDraft:last,draft:tip.draft,kind:tip.kind,canUndo:tip.kind!=="undo",editedAt:tip.at});
    if(tip.draft){
      const times=interval(tip.draft)!;
      // An in-memory projection only. No timer archive is created or modified.
      rounds.push({source:"manual",id,rev:tip.tip,taskId:tip.draft.taskId,limit:0,closed:true,runs:times});
    }
  }
  records.sort((a,b)=>b.editedAt-a.editedAt||a.id.localeCompare(b.id));
  rounds.sort((a,b)=>a.runs[0]-b.runs[0]||a.id.localeCompare(b.id));
  return {book:{records,rounds,unavailable,conflicts},current,group};
}
export async function readManual():Promise<ManualBook>{return (await scan()).book}
function fromExpected(s:Scan,expected:Expected|undefined){
  const record=expected&&s.current.get(expected.id);
  return record&&record.tip===expected?.tip?record:undefined;
}
const reply=(kind:ManualResult["kind"],detail:Omit<ManualResult,"kind">={}):ManualResult=>({kind,...detail});
function intersections(d:Draft,book:ManualBook,history:History,at:number,self?:string){
  const [a,b]=interval(d)!;
  const combined=[...history.records,...book.rounds.filter(r=>r.id!==self)];
  const normalized=activeSpans(combined,at,d.day,1).stats[0];
  return normalized.spans.reduce((sum,x)=>sum+Math.max(0,Math.min(b,x.b)-Math.max(a,x.a)),0);
}
async function readTime(draft:Draft):Promise<History|undefined>{
  const [head,excluded]=await Promise.all([readHead(),readExclusions()]);
  const checked=await checkedHistory(draft.day,head);
  if(checked.unavailable)return;
  // Only a confirmed exclusion releases its occupied interval. Uncertain
  // identities remain visible and continue to guard against manual overlap.
  const {records}=applyExclusions(checked.records,excluded,head);
  const corrections=await readCorrections([...records,...(head?[head]:[])]);
  if(corrections.partial)throw Error("Unverified corrections");
  return {head,records:projectCorrections([...records,...(head?[head]:[])],corrections),overlay:excluded.stamp,corrections:corrections.stamp};
}
const sameHead=(a:Round|undefined,b:Round|undefined)=>a?.id===b?.id&&a?.rev===b?.rev;
let busy=false;
async function append(action:Action,draft:ManualDraft|undefined,expected:Expected|undefined,at:number):Promise<ManualResult>{
  if(!validAt(at))return reply("invalid");
  if(busy)return reply("stale");
  busy=true;
  let e:Event|undefined, applying=false;
  try{
    const s=await scan(), before=fromExpected(s,expected);
    if(action!=="add"&&(!before||at<before.at))return reply("stale");
    let next:Draft|null;
    if(action==="remove"){
      if(!before?.draft)return reply("stale");
      next=null;
    }else if(action==="undo"){
      if(before!.kind==="undo")return reply("stale");
      const prev=before!.parent===null?null:s.group.get(before!.id)?.get(before!.parent)?.draft;
      if(prev===undefined)return reply("unavailable");
      next=prev;
    }else{
      const candidate=draft&&normal(draft,at);
      if(!candidate)return reply("invalid");
      if(action==="edit"&&(!before?.draft||eq(candidate,before.draft)))return reply("stale");
      next=candidate;
    }
    const reasons=(b:ManualBook)=>b.unavailable!==0||b.conflicts!==0;
    let h:History|undefined;
    if(next){
      if(reasons(s.book))return reply("unavailable");
      h=await readTime(next);
      if(!h)return reply("unavailable");
      const overlapMs=intersections(next,s.book,h,at,before?.id);
      if(overlapMs)return reply("overlap",{overlapMs});
    }
    // Check changes in the same lineage and newly arrived overlaps before the
    // single insert. The bridge has no cross-device compare-and-swap.
    const fresh=await scan();
    if(expected&&!fromExpected(fresh,expected))return reply("stale");
    if(next&&h){
      if(reasons(fresh.book))return reply("unavailable");
      const overlapMs=intersections(next,fresh.book,h,at,before?.id);
      if(overlapMs)return reply("overlap",{overlapMs});
      const latest=await readTime(next);
      if(!latest||!sameHead(h.head,latest.head)||h.overlay!==latest.overlay||h.corrections!==latest.corrections)return reply("stale");
    }
    const id=before?.id??"m-"+nt.id(),tip=nt.id();
    if(!pattern.test(id)||!tipPattern.test(tip)||!before&&fresh.group.has(id))return reply("stale");
    e={v:1,id,tip,parent:before?.tip??null,kind:action,at,draft:next};
    const key=keyFor(id,tip);
    if((await nt.storage.get(key))!=null)return reply("stale");
    applying=true;
    let refused=false;
    try{await nt.storage.set(key,e)}catch(err){
      refused=["invalid","forbidden","too_fast","conflict","not_found"].includes((err as {code?:string}|null)?.code??"");
    }
    const raw=await nt.storage.get(key), observed=decode(key,raw);
    if(!observed&&raw==null&&refused)return reply("unavailable");
    if(!observed||observed.parent!==e.parent||observed.at!==e.at||observed.kind!==e.kind||!eq(observed.draft,e.draft))
      return reply("unconfirmed",{id,tip});
    const after=await scan();
    if(after.current.get(id)?.tip!==tip)return reply("unconfirmed",{id,tip});
    // Independent entries may concurrently pass preflight in separate frames.
    // Retain both immutable statements; show the union, not a summed duration.
    const collision=next&&h?intersections(next,after.book,h,at,id):0;
    return reply("saved",collision?{id,tip,overlapMs:collision}:{id,tip});
  }catch{
    return applying&&e?reply("unconfirmed",{id:e.id,tip:e.tip}):reply("unavailable");
  }finally{busy=false}
}
export const saveManual=(draft:ManualDraft,expected?:Expected,now=Date.now())=>append(expected?"edit":"add",draft,expected,now);
export const removeManual=(id:string,tip:string,now=Date.now())=>append("remove",undefined,{id,tip},now);
export const undoManual=(id:string,tip:string,now=Date.now())=>append("undo",undefined,{id,tip},now);
