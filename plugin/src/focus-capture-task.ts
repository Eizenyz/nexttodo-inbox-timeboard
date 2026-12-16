import {Board,type Item} from "./data";
import {bjDay,checkedHistory,readHead,sameFocusFact,focusOwnerKey} from "./focus";
import {ideasFor,type CaptureIdea} from "./focus-notes";

export type {CaptureIdea};
export type CaptureTaskStatus=
  | {kind:"ready";folderId:string;folderName:string;title:string}
  | {kind:"present";taskId:string}
  | {kind:"pending"|"active"|"invalid"|"noInbox"|"stale"|"unavailable"};

type Intent={v:1;id:string;roundId:string;began:number;at:number;folderId:string};
const capturePrefix="focus:ideas:v1:", intentPrefix="focus:capture-task:v1:";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const when=(x:number)=>Number.isSafeInteger(x)&&x>0&&x<8e15;
const creating=new Set<string>();
const normalizeTitle=(s:string)=>s.replace(/\s+/gu," ").trim();
const match=(a:CaptureIdea,b:CaptureIdea)=>a.v===b.v&&a.id===b.id&&a.roundId===b.roundId&&focusOwnerKey(a)===focusOwnerKey(b)&&a.began===b.began&&a.at===b.at&&a.text===b.text;
const keyFor=(a:CaptureIdea)=>capturePrefix+a.roundId+":"+bjDay(a.at)+":"+a.id;
const intentKey=(a:CaptureIdea)=>intentPrefix+a.id;
const safeTitle=(s:string)=>!!s&&s.length<=200&&!/[\u0000-\u001f\u007f-\u009f]/u.test(s);
const sameIntent=(a:Intent,b:Intent)=>a.id===b.id&&a.roundId===b.roundId&&a.began===b.began&&a.at===b.at&&a.folderId===b.folderId;
const inTime=(promise:Promise<unknown>,ms=6000)=>new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("The request outcome is unknown")),ms);
  void promise.then(()=>{clearTimeout(timer);resolve()},error=>{clearTimeout(timer);reject(error)});
});
function decodeIntent(raw:unknown,a:CaptureIdea):Intent|undefined{
  const x=raw as Intent;
  return x?.v===1&&x.id===a.id&&x.roundId===a.roundId&&x.began===a.began&&x.at===a.at&&
    typeof x.folderId==="string"&&uuid.test(x.folderId)&&Object.keys(x).length===6?x:undefined;
}
async function trustedNote(a:CaptureIdea):Promise<"ready"|"active"|"invalid"|"stale"|"unavailable">{
  if(a?.v!==1||typeof a.id!=="string"||!uuid.test(a.id)||typeof a.roundId!=="string"||
    !/^s-[\w-]{1,90}$/.test(a.roundId)||typeof a.taskId!=="string"||!when(a.began)||!when(a.at)||a.at<a.began||
    typeof a.text!=="string"||!safeTitle(normalizeTitle(a.text)))return "invalid";
  const head=await readHead();
  if(head?.id===a.roundId&&!head.closed)return "active";
  const history=await checkedHistory(bjDay(a.began),head);
  if(history.unavailable)return "unavailable";
  const archived=history.records.filter(row=>row.id===a.roundId);
  if(archived.length>1)return "invalid";
  if(head?.id===a.roundId&&archived[0]&&!sameFocusFact(head,archived[0]))return "invalid";
  const round=head?.id===a.roundId?head:archived[0];
  if(!round?.closed||focusOwnerKey(round)!==focusOwnerKey(a)||round.runs[0]!==a.began)return "stale";
  const matching=(await nt.storage.keys()).filter(k=>k.startsWith(capturePrefix)&&k.endsWith(":"+a.id));
  if(matching.length!==1||matching[0]!==keyFor(a))return "stale";
  const notes=await ideasFor(round);
  if(notes.unavailable)return "unavailable";
  return notes.rows.some(b=>match(a,b))?"ready":"stale";
}
function privateInbox(board:Board):string|undefined{
  const id=board.inbox();
  if(!id||!uuid.test(id))return;
  const shares=new Set(board.data.shares.map(s=>s.folder_id)),seen=new Set<string>();
  let next:string|null=id;
  while(next!==null){
    const f=board.folders.get(next);
    if(!f||f.plugin||shares.has(next)||seen.has(next))return;
    seen.add(next);next=f.parent_id;
  }
  return id;
}
type Review={status:CaptureTaskStatus;intent?:Intent;target?:string;visible?:Item};

async function review(a:CaptureIdea,wants?:string):Promise<Review>{
  const kind=await trustedNote(a);
  if(kind!=="ready")return {status:{kind}};
  const raw=await nt.storage.get(intentKey(a)),intent=decodeIntent(raw,a);
  if(raw!==undefined&&!intent)return {status:{kind:"invalid"}};
  const data=await nt.data(), visible=data.tasks.find(t=>t.id===a.id);
  if(visible)return {status:intent?{kind:"present",taskId:visible.id}:{kind:"invalid"},intent,visible};
  const board=new Board(data),target=privateInbox(board);
  if(intent)return {status:{kind:"pending"},intent,target};
  if(!target)return {status:{kind:"noInbox"}};
  if(wants!==undefined&&wants!==target)return {status:{kind:"stale"}};
  return {target,status:{kind:"ready",folderId:target,folderName:board.path(target),title:normalizeTitle(a.text)}};
}

export async function inspectCaptureTask(idea:CaptureIdea):Promise<CaptureTaskStatus>{
  try{return (await review(idea)).status}catch{return {kind:"unavailable"}}
}
export async function promoteCaptureTask(idea:CaptureIdea,folderId:string):Promise<CaptureTaskStatus>{
  if(typeof idea?.id!=="string"||!uuid.test(idea.id)||typeof folderId!=="string"||!uuid.test(folderId))return {kind:"invalid"};
  if(creating.has(idea.id))return {kind:"pending"};
  creating.add(idea.id);
  try{
    const first=await review(idea,folderId);
    if(first.status.kind!=="ready")return first.status;
    const receipt:Intent={v:1,id:idea.id,roundId:idea.roundId,began:idea.began,at:idea.at,folderId};
    try{await inTime(nt.storage.set(intentKey(idea),receipt))}catch{
      // The intent may have been stored. Never start a task from a late or failed reply.
      return {kind:"pending"};
    }
    const second=await review(idea,folderId);
    if(second.status.kind==="present")return second.status;
    if(second.status.kind!=="pending"||!second.intent||!sameIntent(second.intent,receipt)||second.target!==folderId)return {kind:"pending"};
    // The exact source, closed round, original target and our intent are still present. Use exactly
    // the existing capture UUIDv7: even two frames that got this far cannot create two task IDs.
    // acknowledge/read-back below refers to the device copy (the host applies writes optimistically).
    try{await inTime(nt.apply([{op:"task.create",id:idea.id,title:first.status.title,folder_id:folderId}]))}catch{/* Observe once; no retry. */}
    const readback=await review(idea,folderId);
    return readback.status.kind==="present"?readback.status:{kind:"pending"};
  }catch{return {kind:"unavailable"}}
  finally{creating.delete(idea.id)}
}
