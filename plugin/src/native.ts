import type { PluginOp } from "@nexttodo/plugin";
import {tr,type Item} from "./data";
import {planDay,slotOf,validPlan,type Plan} from "./meta";

export type NativeMode="span"|"due";
type Update=Extract<PluginOp,{op:"task.update"}>;
type Desired={date:string;time?:string;from?:string};
type Preview={desired:Desired;op:Update;changed:boolean};
type Verdict={reason:string}|Preview;
export const spanChoice=()=>tr("写入完整时段","Write start and deadline");
export const dueChoice=()=>tr("仅设真实截止","Set real deadline only");

export function nativePreview(t:Item,plan:Plan,mode:NativeMode):Verdict {
  if(!validPlan(plan))return {reason:tr("这段计划已变化。","This plan was changed.")};
  if(t.due_after||t.due?.repeat||t.paused||t.status==="paused"||(t.due&&Object.keys(t.due).some(k=>!["date","time","reminders"].includes(k)))){
    return {reason:tr("原事项用了相对截止、重复或特殊规则，不会覆盖。","The original has a relative, repeating or special deadline. Nothing overwritten.")};
  }
  const slot=slotOf(plan), date=planDay(plan)!;
  if(slot?.to==="24:00"){
    return {reason:tr("原事项不支持 24:00；不会改写成次日截止。请先改插件计划的结束时间。","Native tasks do not accept 24:00. Adjust the plan end first; no next-day deadline will be created.")};
  }
  const desired={date,time:slot?.to,from:mode==="span"?slot?.from:undefined};
  if(t.due&&(t.due.date!==date||(t.due.time||undefined)!==desired.time)){
    return {reason:tr("原事项已有不同的截止，不会覆盖。请用「打开原事项」查看。","There is already a different deadline. Use Open original task to review it.")};
  }
  if(desired.from!==undefined){
    if(t.start&&(t.start!==date||t.start_time!==desired.from)||!t.start&&(t.start_time||t.start_reminders?.length)){
      return {reason:tr("原事项已有不同的开始或开始提醒，不会覆盖。","The original already has a different start or start reminder. Nothing overwritten.")};
    }
  }else if(t.start&&(t.start>date||(t.start===date&&t.start_time&&desired.time&&t.start_time>desired.time))){
    return {reason:tr("这次截止会早于原开始，未写入。","This deadline would be before the existing start. Nothing written.")};
  }else if(!t.start&&(t.start_time||t.start_reminders?.length)){
    return {reason:tr("原事项已有开始时间或提醒，请在原事项中核对。","Check the existing start time or reminders in the original task.")};
  }
  const op:Update={op:"task.update",id:t.id};
  if(!t.due)op.due=desired.time?{date,time:desired.time}:{date};
  if(desired.from!==undefined&&!t.start){op.start=date;op.start_time=desired.from}
  return {desired,op,changed:!!op.due||!!op.start};
}
export function nativeReadBack(t:Item,desired:Desired){
  return t.due?.date===desired.date&&(t.due.time||undefined)===desired.time&&
    (desired.from===undefined||t.start===desired.date&&t.start_time===desired.from);
}
export function nativeCaption(d:Desired){
  return d.date+" "+(d.from?d.from+"–"+d.time:d.time??"");
}
export function nativeConfirmText(t:Item,preview:Preview){
  const {desired,op}=preview;
  const due=tr("真实截止：","Real deadline: ")+desired.date+(desired.time?" "+desired.time:"");
  const start=op.start?tr("开始：","Start: ")+op.start+" "+op.start_time+"\n":tr("原开始不变。\n","Original start stays unchanged.\n");
  const gating=op.start?tr("未到开始时间，事项不会出现在「接下来」，后续事项也可能要等。","Before its start, this task is hidden from Next and later tasks may wait."):
    tr("不会新增开始时间；原有开始规则不变。","No new start time. Existing start rules stay unchanged.");
  const chars=Array.from(t.title), title=chars.slice(0,75).join("")+(chars.length>75?"…":"");
  return tr("写入原事项「","Write to original task “")+title+tr("」？","”?")+"\n\n"+start+due+"\n\n"+gating+"\n"+
    tr("原事项只能有一组开始／截止。本次只写这段；逾时会算逾期。保留其他插件计划，不新增提醒。","The original task has one start/deadline pair. This writes just the selected block; after the deadline the task is overdue. Other plugin plans stay; no new reminders.");
}
