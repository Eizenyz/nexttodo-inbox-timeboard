import {bjDay,checkedHistory,readHead,sameFocusFact,focusOwnerKey,type Round} from "./focus";
import {captureKey,decodeCapture,getResume,ideasFor,type CaptureIdea} from "./focus-notes";
import {inspectCaptureTask} from "./focus-capture-task";

type Event={v:1;id:string;tip:string;parent:string|null;at:number;anchor:string;type:string;value:string};
type Trail={top:Event;kinds:Pick<TriageRow,"linkedTask"|"hintId">};
type Scope="capture"|"outcome";
type Book={trails:Map<string,Trail>;bad:Set<string>;archiveCount:Map<string,number>;unavailable:number};
export type TriageIntent={kind:"filed"|"reopen"}|{kind:"linked";taskId:string}|{kind:"hint";resumeId:string};
export type TriageRow={state:"running"|"pending"|"handled"|"unavailable";kind?:"filed"|"linked"|"hint";tip?:string;linkedTask?:string;hintId?:string};
export type ReviewResult={kind:"saved"|"stale"|"unavailable"|"unconfirmed"|"ineligible";tip?:string};
type Outcome={text:string;tip:string;at:number};
const prefixes={capture:"focus:triage:v1:",outcome:"focus:outcome:v1:"};
const idOK=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,92}$/.test(s);
const atOK=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<8e15;
const archive=/^focus:\d{4}-\d{2}-\d{2}:(s-[A-Za-z0-9_-]{1,90})$/;
const norm=(x:string)=>x.replace(/[\r\n\u2028\u2029]+/gu," ").trim();
const textOK=(x:unknown,len=240):x is string=>typeof x==="string"&&x.length<=len&&norm(x)===x&&!/[\u0000-\u001f\u007f-\u009f]/u.test(x);
const key=(scope:Scope,id:string,tip:string)=>prefixes[scope]+id+":"+tip;
const noteAnchor=(n:CaptureIdea)=>JSON.stringify([n.id,n.roundId,focusOwnerKey(n),n.began,n.at,n.text]);
function roundAnchor(r:Round){
  const s=r.stage;
  // Extending this same round does not move its outcome to another identity.
  // Retain origin + stage; the caller's closed timing is separately reverified.
  return JSON.stringify([r.id,r.taskId,r.runs[0],s?[s.key,s.day,s.from,s.to]:null]);
}
function decode(scope:Scope,k:string,x:unknown):Event|undefined{
  if(!x||typeof x!=="object"||Array.isArray(x))return;
  const e=x as Partial<Event>;
  if(e.v!==1||!idOK(e.id)||!idOK(e.tip)||key(scope,e.id,e.tip)!==k||
    !(e.parent===null||idOK(e.parent)&&e.parent!==e.tip)||!atOK(e.at)||typeof e.anchor!=="string"||!e.anchor||
    Object.keys(e).sort().join(",")!=="anchor,at,id,parent,tip,type,v,value")return;
  if(scope==="outcome")return e.type==="outcome"&&textOK(e.value,160)?e as Event:undefined;
  if(e.type==="linked"||e.type==="hint")return idOK(e.value)?e as Event:undefined;
  return (e.type==="filed"||e.type==="reopen")&&e.value===""?e as Event:undefined;
}
async function book(scope:Scope,ids:Set<string>,limit=720):Promise<Book>{
  const raw=new Set(await nt.storage.keys()),archiveCount=new Map<string,number>(),bad=new Set<string>();
  const target:Array<{id:string;key:string}>=[];
  for(const k of raw){
    const n=archive.exec(k)?.[1];
    if(n)archiveCount.set(n,(archiveCount.get(n)??0)+1);
    if(!k.startsWith(prefixes[scope]))continue;
    const id=k.slice(prefixes[scope].length).split(":",1)[0];
    if(ids.has(id))target.push({id,key:k});
  }
  target.sort((a,b)=>a.key.localeCompare(b.key));
  for(const s of target.slice(limit))bad.add(s.id);
  const groups=new Map<string,Map<string,Event>>();
  for(let i=0;i<Math.min(limit,target.length);i+=16){
    await Promise.all(target.slice(i,Math.min(i+16,limit)).map(async({id,key:k})=>{
      let row;
      try{row=decode(scope,k,await nt.storage.get(k))}catch{/* Incomplete trails stay visible for review. */}
      if(!row){bad.add(id);return}
      let g=groups.get(id);if(!g){g=new Map();groups.set(id,g)}
      g.set(row.tip,row);
    }));
  }
  const trails=new Map<string,Trail>();
  for(const [id,all] of groups){
    if(bad.has(id))continue;
    let root:Event|undefined,invalid=false;
    const children=new Map<string,Event>();
    for(const e of all.values()){
      if(e.parent===null){
        if(root||e.type==="reopen"){invalid=true;break}
        root=e;continue;
      }
      const p=all.get(e.parent);
      if(!p||e.at<p.at||p.anchor!==e.anchor||children.has(p.tip)){invalid=true;break}
      children.set(p.tip,e);
    }
    if(!root||invalid){bad.add(id);continue}
    let top=root,seen=0;
    const kinds:Trail["kinds"]={};
    do{
      seen++;
      if(top.type==="linked")kinds.linkedTask=top.value;
      if(top.type==="hint")kinds.hintId=top.value;
      const child=children.get(top.tip);if(!child)break;top=child;
    }while(seen<=all.size);
    if(seen!==all.size){bad.add(id);continue}
    trails.set(id,{top,kinds});
  }
  return {trails,bad,archiveCount,unavailable:bad.size};
}

function unique(rounds:readonly Round[]){
  const found=new Map<string,Round>(),bad=new Set<string>();
  for(const r of rounds){
    const before=found.get(r.id);
    const equivalent=!before||r===before||
      r.closed&&before.closed&&sameFocusFact(r,before)||!r.closed&&!before.closed&&r.rev===before.rev;
    if(!equivalent){bad.add(r.id);found.delete(r.id)}
    else if(!bad.has(r.id))found.set(r.id,r);
  }
  return found;
}
const ownerVisible=(data:Awaited<ReturnType<typeof nt.data>>,id:string,includeFree=false)=>
  includeFree&&id==="free"||data.tasks.some(t=>t.id===id&&!t.dropped);
async function currentRound(id:string,start:number):Promise<Round|undefined>{
  const [head,keys]=await Promise.all([readHead(),nt.storage.keys()]);
  const sources=new Set(keys.filter(k=>archive.exec(k)?.[1]===id));
  if(sources.size>1)return;
  const candidates:Round[]=[];
  if(sources.size){
    const history=await checkedHistory(bjDay(start),head);
    const r=history.records.filter(row=>row.id===id);
    if(r.length!==1)return;
    candidates.push(...r);
  }
  if(head?.id===id)candidates.push(head);
  const r=unique(candidates).get(id);
  return r?.runs[0]===start?r:undefined;
}
const noteFits=(n:CaptureIdea,r:Round|undefined)=>!!r&&n.roundId===r.id&&focusOwnerKey(n)===focusOwnerKey(r)&&n.began===r.runs[0];
const sameNote=(a:CaptureIdea,b:CaptureIdea|undefined)=>!!b&&noteAnchor(a)===noteAnchor(b);
async function hintProof(note:CaptureIdea,id:string){
  const raw=await nt.storage.get("focus:resume:v1:"+note.taskId+":"+id) as Record<string,unknown>|undefined|null;
  return raw?.v===1&&raw.id===id&&raw.taskId===note.taskId&&raw.text===note.text&&atOK(raw.at)&&
    (raw.parent===null||idOK(raw.parent)&&raw.parent!==id)&&Object.keys(raw).sort().join(",")==="at,id,parent,taskId,text,v";
}
export async function readCaptureTriage(notes:readonly CaptureIdea[],rounds:readonly Round[]){
  const rows=new Map<string,TriageRow>(),ids=new Set(notes.map(n=>n.id)),times=unique(rounds);
  const witnessed=new Map<string,string>(),ambiguous=new Set<string>();
  for(const n of notes){
    const proof=noteAnchor(n),old=witnessed.get(n.id);
    if(old!==undefined&&old!==proof)ambiguous.add(n.id);
    witnessed.set(n.id,proof);
  }
  try{
    const [ledger,data]=await Promise.all([book("capture",ids),nt.data()]);
    let unavailable=0;
    for(let i=0;i<notes.length;i+=12)await Promise.all(notes.slice(i,i+12).map(async note=>{
      const r=times.get(note.roundId), trail=ledger.trails.get(note.id);
      const unknown=()=>{unavailable++;rows.set(note.id,{state:"unavailable"})};
      if(ambiguous.has(note.id)||ledger.bad.has(note.id)||(ledger.archiveCount.get(note.roundId)??0)>1||!noteFits(note,r)||!ownerVisible(data,note.taskId,true)||
        trail&&trail.top.anchor!==noteAnchor(note)){unknown();return}
      if(!r!.closed){rows.set(note.id,{state:"running"});return}
      const next=trail?.top;
      const prior=trail?.kinds;
      if(!next||next.type==="reopen"){rows.set(note.id,{state:"pending",tip:next?.tip,...prior});return}
      // Another device may receive this marker before its linked task/hint.
      // Never hide an unresolved source while that receipt is missing.
      if(next.type==="linked"&&(!ownerVisible(data,next.value)||next.value!==note.id)){unknown();return}
      if(next.type==="hint"){
        try{if(!await hintProof(note,next.value)){unknown();return}}catch{unknown();return}
      }
      rows.set(note.id,{state:"handled",kind:next.type as TriageRow["kind"],tip:next.tip,...prior});
    }));
    return {rows,unavailable};
  }catch{
    for(const n of notes)rows.set(n.id,{state:"unavailable"});
    return {rows,unavailable:notes.length};
  }
}
/** Existing note records, scoped to a verified closed round, not to its task or date. */
export async function readRoundLater295(expected:Round){
  try{
    if(!expected.closed)return;
    const found=await currentRound(expected.id,expected.runs[0]);
    if(!found?.closed||focusOwnerKey(found)!==focusOwnerKey(expected))return;
    const notes=await ideasFor(found),later=notes.rows.filter(note=>note.kind==="later").sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
    const triage=await readCaptureTriage(later,[found]);
    return {rows:later,states:triage.rows,unavailable:notes.unavailable+triage.unavailable,
      pending:later.filter(note=>triage.rows.get(note.id)?.state==="pending").length};
  }catch{return undefined}
}
export async function readRoundOutcomes(rounds:readonly Round[]){
  const rows=new Map<string,Outcome>(),known=unique(rounds);
  try{
    const [records,data]=await Promise.all([book("outcome",new Set(known.keys())),nt.data()]);
    let unavailable=records.unavailable;
    for(const [id,{top}] of records.trails){
      const r=known.get(id);
      if(!r?.closed||!ownerVisible(data,r.taskId)||(records.archiveCount.get(id)??0)>1||roundAnchor(r)!==top.anchor){unavailable++;continue}
      rows.set(id,{text:top.value,tip:top.tip,at:top.at});
    }
    return {rows,unavailable};
  }catch{return {rows,unavailable:1}}
}

const locks=new Set<string>();
async function save(scope:Scope,id:string,expected:string|undefined,at:number,type:string,value:string,anchor:string,verify:()=>Promise<boolean>):Promise<ReviewResult>{
  if(!idOK(id)||!atOK(at)||expected!==undefined&&!idOK(expected))return {kind:"ineligible"};
  const lock=scope+":"+id;if(locks.has(lock))return {kind:"stale"};
  locks.add(lock);
  let e:Event|undefined,submitted=false;
  try{
    const saved=await book(scope,new Set([id]));
    if(saved.bad.has(id))return {kind:"unavailable"};
    const current=saved.trails.get(id)?.top;
    if(current?.tip!==expected||current&&(current.anchor!==anchor||at<current.at))return {kind:"stale"};
    if(!await verify())return {kind:"ineligible"};
    if(current?.type===type&&current.value===value||!current&&(type==="reopen"||type==="outcome"&&!value))return {kind:"saved",tip:current?.tip};
    const fresh=await book(scope,new Set([id]));
    if(fresh.bad.has(id)||fresh.trails.get(id)?.top.tip!==expected)return {kind:"stale"};
    const tip=nt.id();if(!idOK(tip)||(await nt.storage.get(key(scope,id,tip)))!=null)return {kind:"stale"};
    e={v:1,id,tip,parent:expected??null,at,type,value,anchor};
    const k=key(scope,id,tip);
    submitted=true;
    let refused=false;
    try{await nt.storage.set(k,e)}catch(x){refused=["forbidden","invalid","conflict","too_fast","not_found"].includes((x as {code?:string}|null)?.code??"")}
    const got=decode(scope,k,await nt.storage.get(k));
    if(!got||got.at!==at||got.value!==value||got.type!==type||got.anchor!==anchor||got.parent!==e.parent)
      return {kind:refused?"unavailable":"unconfirmed",tip};
    const after=await book(scope,new Set([id]));
    if(after.trails.get(id)?.top.tip!==tip)return {kind:"unconfirmed",tip};
    return {kind:"saved",tip};
  }catch{return submitted&&e?{kind:"unconfirmed",tip:e.tip}:{kind:"unavailable"}}
  finally{locks.delete(lock)}
}

export async function recordCaptureTriage(note:CaptureIdea,action:TriageIntent,expectedTip?:string,now=Date.now()):Promise<ReviewResult>{
  if(!note||!atOK(note.at)||!atOK(note.began)||now<note.at||!action||
    !["filed","reopen","linked","hint"].includes(action.kind))return {kind:"ineligible"};
  const value=action.kind==="linked"?action.taskId:action.kind==="hint"?action.resumeId:"";
  if(action.kind==="linked"&&value!==note.id||action.kind==="hint"&&(note.taskId==="free"||!idOK(value)))return {kind:"ineligible"};
  return save("capture",note.id,expectedTip,now,action.kind,value,noteAnchor(note),async()=>{
    const k=captureKey(note);
    const [raw,keys]=await Promise.all([nt.storage.get(k),nt.storage.keys()]);
    const sources=new Set(keys.filter(x=>x.startsWith("focus:ideas:v1:")&&x.endsWith(":"+note.id)));
    if(sources.size!==1||!sources.has(k)||!sameNote(note,decodeCapture(k,raw)))return false;
    if(action.kind==="linked"){
      const [linked,data]=await Promise.all([inspectCaptureTask(note),nt.data()]);
      return linked.kind==="present"&&linked.taskId===value&&ownerVisible(data,note.taskId,true)&&ownerVisible(data,value);
    }
    const [r,d]=await Promise.all([currentRound(note.roundId,note.began),nt.data()]);
    if(!r?.closed||!noteFits(note,r)||!ownerVisible(d,note.taskId,true))return false;
    if(action.kind!=="hint")return true;
    const h=await getResume(note.taskId);
    return !h.conflict&&!h.unavailable&&h.row?.id===value&&h.row.text===note.text;
  });
}

export async function saveRoundOutcome(round:Round,raw:string,expectedTip?:string,now=Date.now()):Promise<ReviewResult>{
  if(!round?.closed||!idOK(round.id)||round.taskId==="free"||typeof raw!=="string"||
    !round.runs.length||round.runs.length%2||!atOK(now)||round.runs.at(-1)!>now)return {kind:"ineligible"};
  const line=norm(raw);if(!textOK(line,160))return {kind:"ineligible"};
  return save("outcome",round.id,expectedTip,now,"outcome",line,roundAnchor(round),async()=>{
    const [live,data]=await Promise.all([currentRound(round.id,round.runs[0]),nt.data()]);
    return !!live?.closed&&ownerVisible(data,round.taskId)&&sameFocusFact(round,live);
  });
}
