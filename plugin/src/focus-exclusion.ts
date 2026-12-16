import {bjDay,FOCUS,MAX_EXTENDED,MINUTE,readHead,decodeFocusRound,focusOwnerKey,type Round} from "./focus";

type Ref={archive:string;revision:string;fact:string};
type Event={v:1;id:string;tip:string;parent:string|null;excluded:boolean;at:number;ref:Ref};
type Track={first:Event;last:Event};
export type ExclusionBook={
  readonly archiveKeys:Map<string,string[]>;
  readonly tracks:Map<string,Track>;
  readonly broken:Set<string>;
  readonly activeId?:string;
  readonly unavailable:number;
  readonly headReadable:boolean;
  readonly stamp:string;
};
export type ExclusionRow<T extends Round=Round>={round:T;state:"included"|"excluded"|"unavailable";tip?:string};
export type ExclusionResult={kind:"saved"|"stale"|"ineligible"|"unavailable"|"unconfirmed";tip?:string};

const prefix="focus:exclusion:v1:";
const archivePattern=/^focus:(\d{4}-\d{2}-\d{2}):(s-[A-Za-z0-9_-]{1,90})$/;
const idPattern=/^s-[A-Za-z0-9_-]{1,90}$/;
const tipPattern=/^[A-Za-z0-9_-]{1,100}$/;
const validAt=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<8e15;
const keyFor=(id:string,tip:string)=>prefix+id+":"+tip;
const equals=(a:Ref,b:Ref)=>a.archive===b.archive&&a.revision===b.revision&&a.fact===b.fact;

function refFor(r:Round):Ref|undefined {
  if(!r||typeof r!=="object"||!idPattern.test(r.id??"")||r.closed!==true||
    typeof r.rev!=="string"||!r.rev||r.rev.length>160||
    typeof r.taskId!=="string"||!r.taskId||r.taskId.length>200||
    Object.keys(r).some(key=>!["id","rev","taskId","stage","folderId","closed","runs","limit","restUntil","natural","restLength"].includes(key))||
    !Array.isArray(r.runs)||!r.runs.length||r.runs.length%2||r.runs.some((x,i)=>!validAt(x)||i>0&&x<r.runs[i-1]))return;
  const limit=r.limit??FOCUS, active=r.runs.reduce((ms,x,i)=>i%2?ms+x-r.runs[i-1]:ms,0);
  if(!active||limit!==0&&(limit<MINUTE||limit>MAX_EXTENDED||limit%MINUTE!==0||active>limit)||
    r.restUntil!==undefined&&!validAt(r.restUntil))return;
  const s=r.stage;
  if(s!==undefined&&(!s||typeof s.key!=="string"||!s.key||s.key.length>219||
    typeof s.day!=="string"||!/^\d{4}-\d\d-\d\d$/.test(s.day)||
    [s.from,s.to].some(x=>typeof x!=="string"||!/^\d\d:\d\d$/.test(x))||
    Object.keys(s).some(k=>!["key","day","from","to"].includes(k))))return;
  const archive="focus:"+bjDay(r.runs.at(-1)!)+":"+r.id;
  if(!archivePattern.test(archive))return;
  // Exact deterministic witness, independent of storage JSON field order.
  // Never use time alone as identity. A changed archive or revision is review-only.
  const fact=JSON.stringify([focusOwnerKey(r),s?[s.key,s.day,s.from,s.to]:null,limit,r.restUntil??null,r.runs]);
  return {archive,revision:r.rev,fact};
}

function decode(key:string,value:unknown):Event|undefined {
  if(!value||typeof value!=="object"||Array.isArray(value))return;
  const e=value as Partial<Event>,r=e.ref;
  if(e.v!==1||typeof e.id!=="string"||!idPattern.test(e.id)||typeof e.tip!=="string"||!tipPattern.test(e.tip)||key!==keyFor(e.id,e.tip)||
    !(e.parent===null||typeof e.parent==="string"&&tipPattern.test(e.parent)&&e.parent!==e.tip)||
    typeof e.excluded!=="boolean"||!validAt(e.at)||
    !r||typeof r!=="object"||typeof r.archive!=="string"||archivePattern.exec(r.archive)?.[2]!==e.id||
    typeof r.revision!=="string"||!r.revision||r.revision.length>160||typeof r.fact!=="string"||!r.fact||
    Object.keys(e).sort().join(",")!=="at,excluded,id,parent,ref,tip,v"||
    Object.keys(r).sort().join(",")!=="archive,fact,revision")return;
  return e as Event;
}

export async function readExclusions():Promise<ExclusionBook>{
  const head=readHead().then(r=>({id:r?.id,ok:true})).catch(()=>({id:undefined,ok:false}));
  const [keys,active]=await Promise.all([nt.storage.keys(),head]);
  const archiveKeys=new Map<string,string[]>(),tracks=new Map<string,Track>(),broken=new Set<string>();
  const groups=new Map<string,Map<string,Event>>();
  const sorted=Array.from(new Set(keys)).sort();
  const eventKeys:string[]=[];
  let unavailable=active.ok?0:1;
  for(const key of sorted){
    const found=archivePattern.exec(key);
    if(found){
      const id=found[2],collection=archiveKeys.get(id);
      if(collection)collection.push(key);else archiveKeys.set(id,[key]);
    }else if(key.startsWith(prefix))eventKeys.push(key);
  }
  for(let i=0;i<eventKeys.length;i+=24)await Promise.all(eventKeys.slice(i,i+24).map(async key=>{
    let e:Event|undefined;
    try{e=decode(key,await nt.storage.get(key))}catch{/* Keep the affected archive included. */}
    if(!e){
      unavailable++;
      const id=key.slice(prefix.length).split(":",1)[0];
      if(idPattern.test(id))broken.add(id);
      return;
    }
    let all=groups.get(e.id);if(!all){all=new Map();groups.set(e.id,all)}
    all.set(e.tip,e);
  }));
  for(const [id,events] of groups){
    if(broken.has(id))continue;
    let first:Event|undefined,last:Event|undefined,bad=false;
    const children=new Map<string,Event>();
    for(const e of events.values()){
      if(e.parent===null){
        if(first||!e.excluded){bad=true;break}
        first=e;continue;
      }
      const p=events.get(e.parent);
      if(!p||children.has(p.tip)||e.excluded===p.excluded||e.at<p.at||!equals(e.ref,p.ref)){bad=true;break}
      children.set(p.tip,e);
    }
    let n=0;
    if(first&&!bad){last=first;while(n++<events.size&&children.has(last.tip))last=children.get(last.tip)!}
    if(!first||!last||bad||n!==events.size){broken.add(id);unavailable++;continue}
    tracks.set(id,{first,last});
  }
  // Records given to a caller may come from a cached calendar range.
  // Verify the current store for every excluded archive before trusting it.
  const verify=[...tracks.entries()].filter(([,t])=>t.last.excluded);
  for(let i=0;i<verify.length;i+=16)await Promise.all(verify.slice(i,i+16).map(async([id,trail])=>{
    try{
      const raw=await nt.storage.get(trail.first.ref.archive) as Round|undefined|null;
      const live=raw&&refFor(decodeFocusRound(raw));
      if(live&&equals(live,trail.first.ref))return;
    }catch{/* An unreadable identity cannot suppress a known archived fact. */}
    broken.add(id);unavailable++;
  }));
  // Revision tokens are unique; the index shape also detects added/missing
  // archive keys when a caller (e.g. backfill) checks between read and write.
  const stamp=JSON.stringify([active.id,active.ok,unavailable,eventKeys,sorted.filter(k=>archivePattern.test(k)),[...broken].sort()]);
  return {archiveKeys,tracks,broken,activeId:active.id,headReadable:active.ok,unavailable,stamp};
}

function eligible(book:ExclusionBook,ref:Ref|undefined,id:string,active?:Round){
  if(!ref||!book.headReadable||book.activeId===id||active?.id===id||book.broken.has(id))return false;
  const refs=book.archiveKeys.get(id);
  if(refs?.length!==1||refs[0]!==ref.archive)return false;
  const previous=book.tracks.get(id);
  return !previous||equals(previous.first.ref,ref);
}

export function applyExclusions<T extends Round>(archives:readonly T[],book:ExclusionBook,active?:Round){
  const records:T[]=[],rows:ExclusionRow<T>[]=[];
  let unavailable=book.unavailable;
  const variants=new Map<string,Ref>();
  const ambiguous=new Set<string>();
  for(const r of archives){
    const ref=refFor(r);
    if(!ref)continue;
    const earlier=variants.get(r.id);
    if(earlier&&!equals(earlier,ref))ambiguous.add(r.id);else variants.set(r.id,ref);
  }
  for(const round of archives){
    const track=book.tracks.get(round.id);
    const ref=refFor(round);
    const ok=!ambiguous.has(round.id)&&eligible(book,ref,round.id,active);
    // Track unreadable metadata only where it affects the reported archives.
    if(!ok&&track&&!book.broken.has(round.id))unavailable++;
    const state=!ok?"unavailable":track?.last.excluded?"excluded":"included";
    if(state!=="excluded")records.push(round);
    rows.push({round,state,tip:ok?track?.last.tip:undefined});
  }
  return {records,rows,unavailable};
}

let busy=false;
export async function setRoundExclusion(round:Round,excluded:boolean,expectedTip?:string,at=Date.now()):Promise<ExclusionResult>{
  const ref=refFor(round);
  if(!ref||typeof excluded!=="boolean"||!validAt(at)||round.runs.at(-1)!>at)return {kind:"ineligible"};
  if(busy)return {kind:"stale"};
  busy=true;
  let event:Event|undefined,applying=false;
  const id=round.id, prior=(b:ExclusionBook)=>b.tracks.get(id)?.last;
  const check=(b:ExclusionBook):ExclusionResult|undefined=>{
    if(!b.headReadable||b.broken.has(id))return {kind:"unavailable"};
    if(!eligible(b,ref,id))return {kind:"ineligible"};
    const p=prior(b);
    if(p?.tip!==expectedTip||excluded===(p?.excluded??false)||p&&at<p.at)return {kind:"stale"};
  };
  const actual=async()=>{
    const raw=await nt.storage.get(ref.archive) as Round|undefined|null;
    const f=raw&&refFor(decodeFocusRound(raw));
    return !!f&&equals(f,ref);
  };
  try{
    const old=await readExclusions();
    const denied=check(old);if(denied)return denied;
    if(!await actual())return {kind:"ineligible"};
    const tip=nt.id();if(!tipPattern.test(tip)||(await nt.storage.get(keyFor(id,tip)))!=null)return {kind:"stale"};
    const fresh=await readExclusions();
    const changed=check(fresh);if(changed)return changed;
    if(!await actual()||(await readHead())?.id===id)return {kind:"ineligible"};
    event={v:1,id,tip,parent:expectedTip??null,excluded,at,ref};
    const key=keyFor(id,tip);
    applying=true;
    let refused=false;
    try{await nt.storage.set(key,event)}catch(ex){
      refused=["forbidden","invalid","too_fast","conflict","not_found"].includes((ex as {code?:string}|null)?.code??"");
    }
    const written=await nt.storage.get(key), got=decode(key,written);
    if(!got&&written==null&&refused)return {kind:"unavailable"};
    if(!got||got.parent!==event.parent||got.at!==at||got.excluded!==excluded||!equals(got.ref,ref))return {kind:"unconfirmed",tip};
    const latest=await readExclusions();
    // If another device concurrently changed or forked this trail, retain it;
    // explicit reread is required and the original fact stays visible.
    if(!eligible(latest,ref,id)||prior(latest)?.tip!==tip||!await actual())return {kind:"unconfirmed",tip};
    return {kind:"saved",tip};
  }catch{
    return applying&&event?{kind:"unconfirmed",tip:event.tip}:{kind:"unavailable"};
  }finally{busy=false}
}
