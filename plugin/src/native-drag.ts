import type {PluginOp} from "@nexttodo/plugin";
import {Board,dateOf,time,tr,type Item} from "./data";
import {sameTime,slotOf,validPlan,type Slot} from "./meta";
import {planMatchesNative,readMode} from "./place-mode";

const ticketKey="native-drag:v1";
export type DragSource={item:Item;slot:Slot};
export type Ticket={v:1;token:string;source:string;targetId:string;action:"move"|"copy"|"resize";slot:Slot;reminders:string};
export type NativeDragResult={kind:"written"|"review"|"skipped";note:string;ticket?:Ticket};

export function nativeSpan(t:Item):Slot|undefined {
  if(!t.start||t.due?.date!==t.start||!t.start_time||!t.due.time)return;
  const span={day:t.start,from:t.start_time,to:t.due.time};
  if(validPlan(span)&&span.to!=="24:00")return span;
}
export function protectedNative(b:Board,t:Item){
  const path=new Set(b.parents(t.folder_id).map(f=>f.id));
  return !!b.reason(t)||b.data.shares.some(s=>path.has(s.folder_id))||
    !!t.due_after||!!t.due?.repeat||!!t.paused;
}
const wallOk=(p:Slot,resize=false)=>{
  const now=new Date(), date=dateOf(now);
  return validPlan(p)&&p.to!=="24:00"&&(p.day>date||p.day===date&&(resize?p.to:p.from)>time(now.getHours()*60+now.getMinutes()));
};
const validTicket=(p:unknown):p is Ticket=>{
  if(!p||typeof p!=="object"||Array.isArray(p))return false;
  const t=p as Partial<Ticket>;
  return Object.keys(t).length===7&&typeof t.reminders==="string"&&t.v===1&&typeof t.token==="string"&&!!t.token&&
    typeof t.source==="string"&&!!t.source&&typeof t.targetId==="string"&&!!t.targetId&&
    (t.action==="move"||t.action==="copy"||t.action==="resize")&&(t.action!=="copy")===(t.source===t.targetId)&&
    typeof t.slot==="object"&&validPlan(t.slot)&&!!slotOf(t.slot)&&t.slot.to!=="24:00";
};
export async function readDragTicket(){
  const val:unknown=await nt.storage.get(ticketKey);
  return validTicket(val)?val:undefined;
}
const sameTicket=(a:Ticket|undefined,b:Ticket)=>!!a&&a.token===b.token&&a.source===b.source&&
  a.targetId===b.targetId&&a.action===b.action&&a.reminders===b.reminders&&sameTime(a.slot,b.slot);
async function clearTicket(t:Ticket){
  if(sameTicket(await readDragTicket(),t))await nt.storage.remove(ticketKey);
}
// Compare reminder configurations, not host-generated timestamps/status.
const reminderKey=(xs:readonly object[]|undefined)=>JSON.stringify((xs??[]).map(x=>
  Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)))));
export const reminders=(t:Item)=>[reminderKey(t.start_reminders),reminderKey(t.due?.reminders),reminderKey(t.remind_at)].join("/");
const sourceNote=()=>tr("事项、日期或权限已变化，未写入。请刷新或打开原事项。","Task, dates or access changed. Nothing was written. Refresh or open the original.");
const checked=()=>tr("重新读取原生日历；不会重复写入。","Read the native calendar again; do not repeat the write.");
export function dragReviewText(t:Ticket){
  return (t.action==="copy"?tr("尚未确认原生副本","Native copy unconfirmed"):tr("尚未确认原生日程改动","Native schedule change unconfirmed"))+
    " · "+t.slot.day+" "+t.slot.from+"–"+t.slot.to+" · "+checked();
}
export async function reviewDrag(t:Ticket){
  const actual=(await nt.data()).tasks.find(x=>x.id===t.targetId);
  if(!sameTicket(await readDragTicket(),t))return "changed" as const;
  const matches=!!actual&&planMatchesNative(actual,t.slot)&&reminders(actual)===t.reminders;
  // User explicitly checked the fixed target UUID: only read and unlock, never apply again.
  await clearTicket(t);
  return matches?"written":actual?"different":"absent";
}
export async function commitNativeDrag(source:DragSource,target:Slot,accept:(b:Board,t:Item)=>boolean,action:"move"|"resize"="move"):Promise<NativeDragResult>{
  const skip=(text:string):NativeDragResult=>({kind:"skipped",note:text});
  const review=(t:Ticket):NativeDragResult=>({kind:"review",note:dragReviewText(t),ticket:t});
  const id=source.item.id;
  if(action==="resize"&&(target.day!==source.slot.day||target.from!==source.slot.from))return skip(sourceNote());
  if(!wallOk(target,action==="resize"))return skip(tr("原生日历只接受未来且不跨午夜的完整时段。","Native scheduling requires a future time range ending before midnight."));
  if(sameTime(source.slot,target))return skip(tr("原生日程时间未变。","The native schedule did not change."));
  const check=async()=>{
    const [data,m]=await Promise.all([nt.data(),readMode()]);
    const b=new Board(data),current=b.tasks.get(id);
    if(m==="plugin"||!current||!accept(b,current)||protectedNative(b,current)||current.folder_id!==source.item.folder_id||
      !sameTime(nativeSpan(current),source.slot)||reminders(current)!==reminders(source.item))return;
    return {current};
  };

  let ticket:Ticket|undefined, applying=false;
  try{
    const pre:unknown=await nt.storage.get(ticketKey);
    if(validTicket(pre))return review(pre);
    if(pre!==undefined&&pre!==null)return skip(tr("无法读取上一次原生拖动记录，未写入。","The previous native drag could not be read. Nothing written."));
    if(!await check())return skip(sourceNote());
    const token=nt.id();
    ticket={v:1,token,source:id,targetId:id,action,slot:target,reminders:reminders(source.item)};
    // Persist the exact attempt before apply so refresh, double-click and a reopened page won't retry it.
    await nt.storage.set(ticketKey,ticket);
    const live=await check();
    if(!live||!wallOk(target,action==="resize")||!sameTicket(await readDragTicket(),ticket)){
      await clearTicket(ticket);return skip(sourceNote());
    }
    const t=live.current;
    // When sizing an existing native block, never resubmit its start or start reminders.
    const due={...t.due,date:target.day,time:target.to};
    const op:PluginOp=action==="resize"?{op:"task.update",id:t.id,due}:
      {op:"task.update",id:t.id,start:target.day,start_time:target.from,...(source.slot.day===target.day&&source.slot.to===target.to?{}:{due})};
    let rejected=false;
    applying=true;
    try{await nt.apply([op])}catch(e){
      rejected=["invalid","forbidden","too_fast","conflict","not_found"].includes((e as {code?:string}|null)?.code??"");
    }
    for(let i=0;i<2;i++){
      try{
        const actual=(await nt.data()).tasks.find(x=>x.id===ticket!.targetId);
        if(actual&&planMatchesNative(actual,target)&&
          reminders(actual)===ticket.reminders){
          const result:NativeDragResult={kind:"written",ticket,note:action==="resize"?tr("已更新原事项截止时间","Updated the original deadline"):source.slot.day===target.day&&source.slot.to===target.to?tr("已更新原事项开始时间","Start updated"):tr("已移动同一条原生事项","Moved the same native task")};
          try{await clearTicket(ticket)}catch{return {...result,note:result.note+" · "+tr("待核对记录可手动清理","A record is pending review")}}
          return result;
        }
      }catch{/* Absence/transport is not proof of failure after apply. */}
    }
    if(rejected){await clearTicket(ticket);return skip(tr("宿主拒绝更改，未确认新的原生日程。","The host rejected the change; no new native schedule was confirmed."))}
    return review(ticket);
  }catch{
    if(applying&&ticket)return review(ticket);
    if(ticket)try{await clearTicket(ticket)}catch{/* No native write was attempted. */}
    return skip(tr("未能核对权限或保存记录；未提交原生拖动。","Could not check access or save the record; no native drag was submitted."));
  }
}