import type {PluginOp} from "@nexttodo/plugin";
import {Board,open,time,today,tr,type Item} from "./data";
import {entries,pendingSlot,slotOf,validDay,type Plans} from "./meta";
import {nativeSpan} from "./native-drag";
import {checked,readTaskProgress,stagesFor,type Stage} from "./progress";
import {currentEntries} from "./plans";

type Occurrence={due:string;completions:number};
type Receipt={v:1;id:string;token:string;date:string;occurrence?:Occurrence};
export type FinishResult={kind:"done"|"review"|"stop";text:string};
type Descriptor={id:string;date:string;occurrence?:Occurrence;fingerprint:string};
type Trigger={date:string;stage:Stage};
const keyFor=(id:string)=>"segment-finish:"+id;
const result=(kind:FinishResult["kind"],zh:string,en:string):FinishResult=>({kind,text:tr(zh,en)});
const reviewMessage=()=>result("review","已保留分段勾选。原事项完成结果待核对，不会自动重试。","Segment marks kept. Original task completion is unconfirmed and will not be retried automatically.");
const notWritten=()=>result("stop","分段勾选已保存；事项或安排刚有变化，未提交原生完成。","Segment marks saved. Task or plans changed; native completion was not submitted.");
const verified=(receipt:Receipt)=>receipt.occurrence?
  result("done","已核对：这次重复已在原生完成。撤销请用「设置 → 改动记录」，分段记录会保留。","This occurrence is complete in NextTodo. Use Settings → Change history to undo; segment marks are kept."):
  result("done","原事项已完成。撤销请用「设置 → 改动记录」；分段勾选会保留。","Original task completed. Use Settings → Change history to undo; segment marks are kept.");

function simpleOccurrence(t:Item,viewed:string,local:string):Occurrence|undefined{
  const due=t.due,r=due?.repeat;
  if(!due||!r||due.date!==viewed||local!==viewed||t.completions?.last===local||
    Object.keys(r).some(k=>!["every","unit","from","days","until"].includes(k))||
    !["day","week","month"].includes(r.unit)||!["due","done"].includes(r.from)||
    !Number.isInteger(r.every)||r.every<1||r.every>365)return;
  const completions=t.completions?.count??0;
  if(Number.isInteger(completions)&&completions>=0)return {due:due.date,completions};
}
export function finishPolicy(b:Board,t:Item,viewed:string,local=today()):FinishResult|undefined{
  if(!open(t)||b.locked(t.folder_id)||b.data.shares.some(s=>b.parents(t.folder_id).some(f=>f.id===s.folder_id))){
    return result("stop","这是共享、只读或已结束的事项；请在原事项核对。","This item is shared, read-only or already closed. Review the original.");
  }
  if(b.pending(t.id)||b.data.dependencies.some(d=>d.after===t.id&&!b.data.tasks.some(x=>x.id===d.before))){
    return result("stop","分段已记录；还有未完成或不可见的前置事项，原事项未完成。","Segments saved. A prerequisite is unfinished or unavailable, so the original remains open.");
  }
  const n=new Date(), wall=time(n.getHours()*60+n.getMinutes());
  const startsLater=t.start&&(t.start>local||t.start===local&&!!t.start_time&&t.start_time>wall);
  if(t.status==="waiting"&&!startsLater){
    return result("stop","原事项仍在等待，请在原事项核对；未提交完成。","The original is still waiting. Check it in NextTodo; completion was not submitted.");
  }
  if(t.due_after||t.paused||t.status==="paused"||
    t.due&&Object.keys(t.due).some(k=>!["date","time","reminders","repeat"].includes(k))||
    t.due?.repeat&&!simpleOccurrence(t,viewed,local)){
    return result("stop","这不是今天可确认的一次普通重复或用了特殊规则。请打开原事项完成，分段勾选已保留。","This occurrence or date rule cannot be verified here. Complete the original in NextTodo; segment marks are kept.");
  }
  return undefined;
}
async function assess(id:string,day:string,accept:(b:Board,t:Item)=>boolean,trigger?:Trigger):Promise<Descriptor|FinishResult>{
  const local=today(),[data,items]=await Promise.all([nt.data(),currentEntries(id)]);
  const b=new Board(data),t=b.tasks.get(id);
  if(!t||!accept(b,t))return notWritten();
  const denied=finishPolicy(b,t,day,local);
  if(denied)return denied;
  if(items.some(e=>pendingSlot(e.value)))return result("stop","仍有时段待核对原生日历。勾选已保存，先处理该时段。","A native time block is pending review. Marks were saved; check that block first.");
  const occurrence=simpleOccurrence(t,day,local);
  const map:Plans=new Map([[id,items]]);
  const native=nativeSpan(t);
  const days=occurrence?[day]:Array.from(new Set([...(native?[native.day]:[]),...entries(map,id).flatMap(x=>{
    const s=slotOf(x.value);return s?[s.day]:[];
  })])).sort();
  const grouped=days.map(date=>({date,stages:stagesFor(t,date,map)})).filter(x=>x.stages.length);
  const total=grouped.reduce((sum,x)=>sum+x.stages.length,0);
  if(!total)return result("stop","没有可完成的定时段；只排日期或历史记录不算。","No scheduled segments to complete. Date-only plans and history don't count.");
  if(trigger){
    const current=grouped.find(x=>x.date===trigger.date)?.stages.find(s=>s.key===trigger.stage.key);
    if(!current||current.slot.from!==trigger.stage.slot.from||current.slot.to!==trigger.stage.slot.to||
      [...current.aliases].sort().join("|")!==[...trigger.stage.aliases].sort().join("|"))return notWritten();
  }
  const records=await Promise.all(grouped.map(x=>readTaskProgress(x.date,id)));
  if(records.some(m=>m===null))return result("stop","有分段记录暂时无法核对，未完成原事项。","Some segment marks could not be verified. The original remains open.");
  const done=grouped.reduce((sum,x,i)=>sum+x.stages.filter(s=>checked(s,records[i]!)).length,0);
  if(done!==total)return result("stop","仍有未勾分段（"+done+"/"+total+"），原事项未完成。","Some segments are unmarked ("+done+"/"+total+"); the original remains open.");
  return {id,date:local,occurrence,fingerprint:JSON.stringify(grouped.map(x=>[x.date,x.stages.map(s=>[s.key,s.slot.from,s.slot.to,s.aliases.slice().sort()])]))};
}
function decode(raw:unknown,id:string):Receipt|undefined|null{
  if(raw===undefined||raw===null)return undefined;
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const t=raw as Partial<Receipt>,o=t.occurrence;
  if(t.v!==1||t.id!==id||typeof t.token!=="string"||!t.token||!validDay(t.date))return null;
  if(o&&(!validDay(o.due)||!Number.isInteger(o.completions)||o.completions<0||o.due!==t.date))return null;
  return {v:1,id,token:t.token,date:t.date,...(o?{occurrence:{due:o.due,completions:o.completions}}:{})};
}
const readReceipt=async(id:string)=>decode(await nt.storage.get(keyFor(id)),id);
const sameReceipt=(a:Receipt|undefined|null,b:Receipt)=>!!a&&a.token===b.token&&a.id===b.id&&a.date===b.date&&
  a.occurrence?.due===b.occurrence?.due&&a.occurrence?.completions===b.occurrence?.completions;
async function clear(receipt:Receipt){
  if(sameReceipt(await readReceipt(receipt.id),receipt))await nt.storage.remove(keyFor(receipt.id));
}
export async function pendingCompletion(id:string){return !!await readReceipt(id);}
async function confirmState(receipt:Receipt){
  const t=(await nt.data()).tasks.find(t=>t.id===receipt.id);
  if(!t)return "absent";
  if(receipt.occurrence){
    return t.completions?.count===receipt.occurrence.completions+1&&t.completions.last===receipt.date?"yes":
      !t.dropped&&open(t)&&(t.completions?.count??0)===receipt.occurrence.completions&&t.due?.date===receipt.occurrence.due?"same":"changed";
  }
  return !t.dropped&&(typeof t.done_at==="number"||t.status==="done")?"yes":open(t)?"same":"changed";
}
export async function finishSegmentTask(id:string,day:string,accept:(b:Board,t:Item)=>boolean,cause:"check"|"button",trigger?:Trigger):Promise<FinishResult>{
  let receipt:Receipt|undefined, submitted=false;
  try{
    const old=await readReceipt(id);
    if(old===null)return result("stop","无法读取原生完成核对记录，分段勾选已保留。请打开原事项核对。","Completion record is unreadable. Segment marks are kept; review the original.");
    if(old){
      if(cause==="check")return reviewMessage(); // Only a person's explicit verify action clears uncertainty.
      const state=await confirmState(old);
      if(state==="yes"){await clear(old);return verified(old)}
      if(state==="absent")return reviewMessage();
      await clear(old);
      return result("stop","未读到这次原生完成；本次只核对，没有重复提交。分段勾选保留。","This native completion wasn't found; the check did not retry the write. Segment marks are kept.");
    }
    const first=await assess(id,day,accept,trigger);
    if("kind" in first)return first;
    receipt={v:1,id,token:nt.id(),date:first.date,...(first.occurrence?{occurrence:first.occurrence}:{})};
    await nt.storage.set(keyFor(id),receipt);
    const latest=await assess(id,day,accept,trigger);
    if("kind" in latest){await clear(receipt);return latest}
    if(first.fingerprint!==latest.fingerprint||first.date!==latest.date||
      first.occurrence?.due!==latest.occurrence?.due||first.occurrence?.completions!==latest.occurrence?.completions||
      !sameReceipt(await readReceipt(id),receipt)){
      await clear(receipt);return notWritten();
    }
    const op:PluginOp={op:"task.update",id,done:true,today:latest.date,...(latest.occurrence?{occurrence:latest.occurrence}:{})};
    submitted=true;
    let refused=false;
    try{await nt.apply([op])}catch(e){
      refused=["invalid","forbidden","too_fast","conflict","not_found"].includes((e as {code?:string}|null)?.code??"");
    }
    for(let i=0;i<2;i++){
      try{
        if(await confirmState(receipt)==="yes"){
          try{await clear(receipt)}catch{/* Completion was independently verified. */}
          return verified(receipt);
        }
      }catch{/* A successful or uncertain application must never be retried blindly. */}
    }
    if(refused){
      await clear(receipt);
      return result("stop","原生拒绝完成；分段勾选仍保留。请到原事项核对权限或状态。","NextTodo refused completion. Marks are kept; check the original task's permissions and status.");
    }
    return reviewMessage();
  }catch{
    if(submitted)return reviewMessage();
    if(receipt)try{await clear(receipt)}catch{/* No request was submitted. */}
    return result("stop","未能核对原事项，分段勾选已保留；没有提交原生完成。","Could not verify the original task. Segment marks are kept; native completion was not submitted.");
  }
}
