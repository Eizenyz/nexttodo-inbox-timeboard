import {bjDay,readHead,view,focusOwnerKey,type Round} from "./focus";

export type NoteRound=Pick<Round,"id"|"taskId"|"folderId"|"runs">;
export type CaptureKind="later"|"progress";
/* Do not add fields to the legacy v1 note itself, which older releases decode strictly. */
type StoredIdea={v:1;id:string;roundId:string;taskId:string;folderId?:string;began:number;at:number;text:string};
type Idea=StoredIdea&{kind?:CaptureKind};
type Resume={v:1;id:string;taskId:string;parent:string|null;at:number;text:string};
type Writes<T>={kind:"saved"|"invalid"|"stale"|"unconfirmed"|"unavailable";row?:T;kindConfirmed?:boolean};
const ideaPrefix="focus:ideas:v1:", resumePrefix="focus:resume:v1:";
const idOK=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,90}$/.test(s);
const timeOK=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<8e15;
const body=(s:string)=>s.replace(/[\r\n\u2028\u2029]+/g," ").trim();
const validText=(s:unknown,len:number,empty=false):s is string=>typeof s==="string"&&(empty||!!s)&&s.length<=len&&body(s)===s;
export const validResumeTask=(id:string)=>id!=="free"&&idOK(id);
function ideaKey(r:Pick<Idea,"roundId"|"at"|"id">){return ideaPrefix+r.roundId+":"+bjDay(r.at)+":"+r.id}
function resumeKey(r:Pick<Resume,"taskId"|"id">){return resumePrefix+r.taskId+":"+r.id}
const typeKey=(r:StoredIdea)=>"focus:idea-kind:v1:"+r.roundId+":"+bjDay(r.at)+":"+r.id;
const validKind=(s:unknown):s is CaptureKind=>s==="later"||s==="progress";
function acceptedKind(raw:unknown,r:StoredIdea):CaptureKind|undefined{
  const x=raw as {v?:unknown;source?:unknown;kind?:unknown}|undefined;
  return x?.v===1&&x.source===ideaKey(r)&&validKind(x.kind)?x.kind:undefined;
}
export function captureKindLabel(kind:CaptureKind|undefined,tr:(zh:string,en:string)=>string){
  return kind==="later"?tr("晚点处理","For later"):kind==="progress"?tr("本轮进展","Round progress"):tr("未分类","Uncategorized");
}
export async function withCaptureKinds(rows:readonly Idea[],keys:ReadonlySet<string>):Promise<Idea[]>{
  const typed:Idea[]=[];
  for(let i=0;i<rows.length;i+=12)typed.push(...await Promise.all(rows.slice(i,i+12).map(async row=>{
    const key=typeKey(row);if(!keys.has(key))return row;
    try{const kind=acceptedKind(await nt.storage.get(key),row);return kind?{...row,kind}:row}
    catch{return row}
  })));
  return typed;
}
export const sameNoteRound=(a:NoteRound,b:NoteRound)=>a.id===b.id&&focusOwnerKey(a)===focusOwnerKey(b)&&a.runs[0]===b.runs[0];
function readIdea(key:string,x:any):Idea|undefined{
  if(x?.v!==1||!idOK(x.id)||!idOK(x.roundId)||!timeOK(x.began)||!timeOK(x.at)||x.at<x.began||!validText(x.text,240)||ideaKey(x)!==key)return;
  const fields=Object.keys(x).sort().join(",");
  if(idOK(x.folderId)&&fields==="at,began,folderId,id,roundId,text,v")return {...x,taskId:"free"};
  if(idOK(x.taskId)&&fields==="at,began,id,roundId,taskId,text,v")return x;
}
const readResume=(key:string,x:any):Resume|undefined=>x?.v===1&&idOK(x.id)&&idOK(x.taskId)&&validResumeTask(x.taskId)&&(x.parent===null||idOK(x.parent)&&x.parent!==x.id)&&timeOK(x.at)&&validText(x.text,240,true)&&Object.keys(x).sort().join(",")==="at,id,parent,taskId,text,v"&&resumeKey(x)===key?x:undefined;
const ideaBelongs=(e:Idea,r:NoteRound)=>e.roundId===r.id&&focusOwnerKey(e)===focusOwnerKey(r)&&e.began===r.runs[0];
async function readRows<T>(filter:(key:string)=>boolean,decode:(key:string,x:unknown)=>T|undefined){
  const indexed=new Set(await nt.storage.keys()),keys=[...indexed].filter(filter),rows:T[]=[];
  let unavailable=0;
  for(let i=0;i<keys.length;i+=12){
    for(const value of await Promise.all(keys.slice(i,i+12).map(async key=>{
      try{return decode(key,await nt.storage.get(key))}catch{return undefined}
    })))if(value)rows.push(value);else unavailable++;
  }
  return {rows,unavailable,indexed};
}
export async function ideasFor(round:NoteRound){
  const r=await readRows(key=>key.startsWith(ideaPrefix+round.id+":"),readIdea);
  const rows=r.rows.filter(e=>ideaBelongs(e,round)).sort(sort);
  return {rows:await withCaptureKinds(rows,r.indexed),unavailable:r.unavailable+r.rows.length-rows.length};
}
const sort=(a:Idea,b:Idea)=>a.at-b.at||a.id.localeCompare(b.id);
export async function ideasOnDay(day:string,rounds:readonly NoteRound[],visible:(id:string)=>boolean){
  const groups=new Map<string,NoteRound>(), ambiguous=new Set<string>();
  for(const r of rounds){
    const prior=groups.get(r.id);
    if(prior&&!sameNoteRound(prior,r))ambiguous.add(r.id);
    groups.set(r.id,r);
  }
  const r=await readRows(k=>k.startsWith(ideaPrefix)&&k.split(":")[4]===day,readIdea);
  const rows=r.rows.filter(e=>{
    const round=groups.get(e.roundId);
    return !ambiguous.has(e.roundId)&&!!round&&visible(e.taskId)&&ideaBelongs(e,round);
  }).sort(sort);
  return {rows:await withCaptureKinds(rows,r.indexed),unavailable:r.unavailable};
}
export async function getResume(taskId:string){
  if(!validResumeTask(taskId))return {row:undefined,unavailable:false,conflict:false};
  const r=await readRows(key=>key.startsWith(resumePrefix+taskId+":"),readResume);
  const map=new Map(r.rows.map(e=>[e.id,e])), claimed=new Set(r.rows.flatMap(e=>e.parent?[e.parent]:[]));
  const leaves=r.rows.filter(e=>!claimed.has(e.id));
  const seen=new Set<string>();let leaf:Resume|undefined=leaves[0];
  while(leaf&&!seen.has(leaf.id)){seen.add(leaf.id);leaf=leaf.parent?map.get(leaf.parent):undefined}
  const conflict=r.rows.length>0&&(leaves.length!==1||seen.size!==r.rows.length||r.rows.some(e=>e.parent!==null&&!map.has(e.parent)));
  return {row:conflict||r.unavailable?undefined:leaves[0],unavailable:!!r.unavailable,conflict};
}
async function put<T extends Idea|Resume>(key:string,row:T,decode:(key:string,x:unknown)=>T|undefined,value:NonNullable<Parameters<typeof nt.storage.set>[1]>=row):Promise<Writes<T>>{
  try{if((await nt.storage.get(key))!=null)return {kind:"stale"}}catch{return {kind:"unavailable"}}
  try{await nt.storage.set(key,value)}catch{/* May be committed; use receipt. */}
  try{
    const check=decode(key,await nt.storage.get(key)) as Record<string,unknown>|undefined;
    if(check&&Object.entries(row).every(([k,v])=>check[k]===v))return {kind:"saved",row};
  }catch{/* Recheck manually; don't retry or clear user input. */}
  return {kind:"unconfirmed",row};
}
export async function addIdea(expected:NoteRound,raw:string,now=Date.now(),category?:CaptureKind):Promise<Writes<Idea>>{
  const text=body(raw);
  if(!validText(text,240)||!timeOK(now))return {kind:"invalid"};
  let live;
  try{live=await readHead()}catch{return {kind:"unavailable"}}
  if(!live||!sameNoteRound(live,expected)||view(live,now).done||view(live,now).clockError)return {kind:"stale"};
  const record:Idea={v:1,id:nt.id(),roundId:live.id,taskId:live.taskId,...(live.folderId?{folderId:live.folderId}:{}),began:live.runs[0],at:now,text};
  if(!idOK(record.id)||!idOK(record.roundId)||!idOK(record.taskId))return {kind:"invalid"};
  const {taskId,...stored}=record;
  const result=await put(ideaKey(record),record,readIdea,record.folderId?stored:record);
  if(!validKind(category)||!result.row)return result;
  // First save the original. A failure of optional metadata must never lose the note or
  // cause a duplicate submission. Stores that time out are verified once, not retried.
  const tag=typeKey(record);
  try{await nt.storage.set(tag,{v:1,source:ideaKey(record),kind:category})}catch{/* Read back even after a lost acknowledgement. */}
  try{
    if(acceptedKind(await nt.storage.get(tag),record)===category)return {...result,row:{...record,kind:category},kindConfirmed:true};
  }catch{/* A missing/unknown tag is still a readable note. */}
  return {...result,kindConfirmed:false};
}
export async function setResume(taskId:string,raw:string,prior:string|null,now=Date.now()):Promise<Writes<Resume>>{
  const text=body(raw);
  if(!validResumeTask(taskId)||!validText(text,240,true)||!timeOK(now))return {kind:"invalid"};
  let current;
  try{current=await getResume(taskId)}catch{return {kind:"unavailable"}}
  if(current.unavailable)return {kind:"unavailable"};
  if(current.conflict||(current.row?.id??null)!==prior)return {kind:"stale"};
  if((current.row?.text??"")===text)return {kind:"saved",row:current.row};
  const e:Resume={v:1,id:nt.id(),parent:prior,taskId,at:now,text};
  if(!idOK(e.id))return {kind:"invalid"};
  return put(resumeKey(e),e,readResume);
}
export type CaptureIdea=Idea;
export {ideaPrefix as capturePrefix,ideaKey as captureKey,readIdea as decodeCapture};