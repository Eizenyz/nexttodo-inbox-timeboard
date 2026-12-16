
import {readHead,submit,view,type Round,type Start} from "./focus";
type Replies="started"|"unchanged"|"old-unconfirmed"|"old-kept"|"new-unconfirmed";
type Deps={read:typeof readHead;write:typeof submit};
const pending=new Set<string>();
type Result={kind:Replies;round?:Round};
/** One existing active slot. No start write before a verified finish;
 the SDK has no cross-device atomic CAS, so each transition also uses submit's
 own read-before/write/read-back guard and never retries a write. */
export async function switchFocus297(expected:Round,target:Start,now:()=>number,eligible:()=>Promise<boolean>,
  finished?:(r:Round)=>void,deps:Deps={read:readHead,write:submit}):Promise<Result>{
 if(pending.has(expected.id)||target.folderId||target.taskId==="free"||target.taskId===expected.taskId)return {kind:"unchanged"};
 pending.add(expected.id);
 try{
   try{
     const live=await deps.read();
     const state=live?view(live,now()):undefined;
     if(live?.id!==expected.id||live?.rev!==expected.rev||!state||state.clockError||state.mode!=="running"&&state.mode!=="paused"||
        !await eligible())return {kind:"unchanged"};
   }catch{return {kind:"unchanged"}}
   let closed:Round;
   try{
     closed=await deps.write(expected,"finish",now());
     if(closed.id!==expected.id||!closed.closed)return {kind:"old-unconfirmed"};
   }catch{return {kind:"old-unconfirmed"}}
   try{finished?.(closed)}catch{/* notification is not part of the durable transition */}
   try{if(!await eligible())return {kind:"old-kept",round:closed}}
   catch{return {kind:"old-kept",round:closed}}
   try{return {kind:"started",round:await deps.write(closed,target,now())}}
   catch{return {kind:"new-unconfirmed",round:closed}}
 }finally{pending.delete(expected.id)}
}
export function switchMessage297(result:Replies,tr:(zh:string,en:string)=>string){
  if(result==="started")return "";
  if(result==="old-unconfirmed")return tr("原轮结束未核对，没有启动新一轮。请先查看计时状态。","Old round’s end could not be verified; no new timer was started. Check the timer.");
  if(result==="old-kept")return tr("原轮已保存。新事项已变动，没有开新一轮。","Old round saved. The new task changed, so no new timer started.");
  if(result==="new-unconfirmed")return tr("原轮已保存，新一轮尚未核对。请查看当前计时，不会自动重试。","Old round saved; new timer unverified. Check the current timer. Nothing retried.");
  return tr("计时或事项已变动，没有切换。","The timer or task changed. Nothing was switched.");
}
