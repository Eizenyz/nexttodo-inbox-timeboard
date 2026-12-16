import {bjDay,checkedHistory,DAY,midnight,readHead,focusOwnerKey,type Round} from "./focus";
import {capturePrefix,captureKey,decodeCapture,getResume,sameNoteRound,setResume,validResumeTask,withCaptureKinds,type CaptureIdea,type NoteRound} from "./focus-notes";

export type {CaptureIdea};
export type SearchScope={from:string;to:string;query?:string;taskId?:string;limit?:number};
export type SearchResult={kind:"ok"|"invalid"|"unavailable";rows:CaptureIdea[];matched:number;unavailable:number;truncated:boolean;more:boolean;examined:number};
type Promotion={prior:string|null;allowReplace?:boolean};
const idPattern=/^[A-Za-z0-9_-]{1,90}$/;
const archivedKey=/^focus:\d{4}-\d{2}-\d{2}:(s-[A-Za-z0-9_-]{1,90})$/;
const CAP=240,MAX_RESULTS=60;
const validAt=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<8e15;
const validDay=(s:unknown):s is string=>{
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<"1900-01-01")return false;
  const n=midnight(s);return Number.isFinite(n)&&bjDay(n)===s;
};
const fold=(s:string)=>s.normalize("NFKC").toLowerCase();
const response=(kind:SearchResult["kind"]):SearchResult=>({kind,rows:[],matched:0,unavailable:0,truncated:false,more:false,examined:0});
const consistent=(a:NoteRound,b:NoteRound)=>sameNoteRound(a,b)&&a.runs.length===b.runs.length&&a.runs.every((t,i)=>t===b.runs[i]);
function trustworthy(rounds:readonly NoteRound[]){
  const known=new Map<string,NoteRound>(),ambiguous=new Set<string>();
  for(const r of rounds){
    if(ambiguous.has(r.id))continue;
    const old=known.get(r.id);
    // A trustworthy session must have a unique time/owner anchor. Divergent
    // copies of an archive are never silently associated with a capture.
    if(old&&!consistent(old,r)){known.delete(r.id);ambiguous.add(r.id)}
    else known.set(r.id,r);
  }
  return known;
}
const inRound=(note:CaptureIdea,r:NoteRound|undefined)=>!!r&&note.roundId===r.id&&focusOwnerKey(note)===focusOwnerKey(r)&&note.began===r.runs[0];

export async function searchCaptures(scope:SearchScope,rounds:readonly NoteRound[],visible:(id:string)=>boolean):Promise<SearchResult>{
  const {from,to,query="",taskId,limit=32}=scope;
  if(!validDay(from)||!validDay(to)||from>to||midnight(to)-midnight(from)>30*DAY||
    typeof query!=="string"||query.length>120||typeof taskId!=="undefined"&&(!idPattern.test(taskId))||
    !Number.isInteger(limit)||limit<1||limit>MAX_RESULTS)return response("invalid");
  const terms=Array.from(new Set(fold(query).trim().split(/\s+/u).filter(Boolean)));
  if(terms.length>20)return response("invalid");
  const known=trustworthy(rounds),wanted=new Set<string>();
  for(const r of known.values())if((!taskId||!r.folderId&&r.taskId===taskId)&&(r.taskId==="free"||visible(r.taskId)))wanted.add(r.id);
  if(!wanted.size)return response("ok");
  try{
    // Key contains Beijing date and round identity, so do not fetch unrelated
    // task bodies, other months, continuation hints, or any CSV source data.
    const buckets:Array<{key:string;day:string;id:string;owner:string}>=[];
    const keys=new Set(await nt.storage.keys()),archiveCounts=new Map<string,number>();
    for(const key of keys){
      const id=archivedKey.exec(key)?.[1];
      if(id&&wanted.has(id))archiveCounts.set(id,(archiveCounts.get(id)??0)+1);
    }
    let unavailable=0;
    for(const key of keys){
      if(!key.startsWith(capturePrefix))continue;
      const [owner,day,id,extra]=key.slice(capturePrefix.length).split(":");
      if(extra!==undefined||!owner||!wanted.has(owner)||!day||day<from||day>to||!validDay(day)||!id||!idPattern.test(id))continue;
      // Even an earlier conflicting archive outside the supplied window
      // prevents this capture from being presented as belonging to one round.
      if((archiveCounts.get(owner)??0)>1){unavailable++;continue}
      buckets.push({key,day,id,owner});
    }
    buckets.sort((a,b)=>b.day.localeCompare(a.day)||b.id.localeCompare(a.id)||a.key.localeCompare(b.key));
    const queue=buckets.slice(0,CAP),found:CaptureIdea[]=[];
    for(let i=0;i<queue.length;i+=16){
      const chunk=await Promise.all(queue.slice(i,i+16).map(async ({key,owner})=>{
        try{
          const note=decodeCapture(key,await nt.storage.get(key));
          return note&&inRound(note,known.get(owner))?note:undefined;
        }catch{return undefined}
      }));
      for(const note of chunk){
        if(!note){unavailable++;continue}
        const s=fold(note.text);
        if(terms.every(t=>s.includes(t)))found.push(note);
      }
    }
    const shown=found.filter(n=>n.taskId==="free"||visible(n.taskId));
    shown.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
    const truncated=queue.length!==buckets.length;
    return {kind:"ok",rows:await withCaptureKinds(shown.slice(0,limit),keys),matched:shown.length,unavailable,truncated,more:truncated||shown.length>limit,examined:queue.length};
  }catch{return response("unavailable")}
}

export const recentTaskCaptures=(taskId:string,from:string,to:string,rounds:readonly NoteRound[],visible:(id:string)=>boolean,limit=5)=>
  searchCaptures({from,to,taskId,limit},rounds,visible);

const exactNote=(a:CaptureIdea,b:CaptureIdea)=>a.id===b.id&&focusOwnerKey(a)===focusOwnerKey(b)&&a.roundId===b.roundId&&a.began===b.began&&a.at===b.at&&a.text===b.text;
function currentTask(d:Awaited<ReturnType<typeof nt.data>>,id:string){
  // Never use task title as identity. An item removed/dropped while a search
  // is open is not a destination, even if a task with the same title remains.
  return d.tasks.some(t=>t.id===id&&!t.dropped);
}

async function authoritativeRound(note:CaptureIdea):Promise<Round|undefined>{
  const [head,keys]=await Promise.all([readHead(),nt.storage.keys()]);
  const archive=new Set(keys.filter(k=>archivedKey.exec(k)?.[1]===note.roundId));
  if(archive.size>1)return;
  const rows:Round[]=[];
  if(archive.size){
    const checked=await checkedHistory(bjDay(note.began),head);
    const matches=checked.records.filter(r=>r.id===note.roundId);
    if(matches.length!==1)return;
    rows.push(matches[0]);
  }
  if(head?.id===note.roundId)rows.push(head);
  const found=trustworthy(rows).get(note.roundId) as Round|undefined;
  return inRound(note,found)?found:undefined;
}

type PromoteResult={kind:"saved"|"invalid"|"stale"|"unconfirmed"|"unavailable"|"confirm";row?:NonNullable<Awaited<ReturnType<typeof getResume>>["row"]>};
let promotionActive=false;
export async function promoteCapture(expected:CaptureIdea,options:Promotion,now=Date.now()):Promise<PromoteResult>{
  if(!expected||!validResumeTask(expected.taskId)||!idPattern.test(expected.roundId)||!idPattern.test(expected.id)||
    !validAt(now)||!validAt(expected.at)||!validAt(expected.began)||now<expected.at||!options||
    !(options.prior===null||typeof options.prior==="string"&&idPattern.test(options.prior)))return {kind:"invalid"};
  if(promotionActive)return {kind:"stale"};
  promotionActive=true;
  try{
    const key=captureKey(expected), original=decodeCapture(key,await nt.storage.get(key));
    if(!original||!exactNote(original,expected))return {kind:"stale"};
    const [matched,data,prior]=await Promise.all([authoritativeRound(original),nt.data(),getResume(original.taskId)]);
    if(!matched||!currentTask(data,original.taskId))return {kind:"stale"};
    if(prior.unavailable)return {kind:"unavailable"};
    if(prior.conflict||(prior.row?.id??null)!==options.prior||prior.row&&now<prior.row.at)return {kind:"stale"};
    if(prior.row?.text===original.text)return {kind:"saved",row:prior.row};
    if(prior.row?.text&&options.allowReplace!==true)return {kind:"confirm"};
    const [newRound,fresh,taskSnapshot]=await Promise.all([authoritativeRound(original),nt.storage.get(key),nt.data()]);
    const reread=decodeCapture(key,fresh);
    if(!reread||!exactNote(original,reread)||!newRound||!currentTask(taskSnapshot,original.taskId))return {kind:"stale"};
    const result=await setResume(original.taskId,original.text,options.prior,now);
    if(result.kind!=="saved")return result;
    try{
      const observed=await getResume(original.taskId);
      if(result.row&&observed.row?.id===result.row.id&&observed.row.text===original.text&&!observed.conflict&&!observed.unavailable)
        return {kind:"saved",row:observed.row};
    }catch{/* The capture is still saved; check before retrying the copy. */}
    return {kind:"unconfirmed",row:result.row};
  }catch{return {kind:"unavailable"}}
  finally{promotionActive=false}
}
