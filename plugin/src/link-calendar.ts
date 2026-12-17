import {Board,dateOf,time,tr,type Item} from "./data";
import {matches,pendingSlot,type Entry,type Slot} from "./meta";
import {priorSegmentMark} from "./progress";
import {currentEntries} from "./plans";
import {protectedNative,readDragTicket,reminders} from "./native-drag";
import {readMode,planMatchesNative} from "./place-mode";

const facts=(t:Item)=>JSON.stringify([t.id,t.folder_id,t.start,t.start_time,t.due?.date,t.due?.time,reminders(t)]);
const stale=()=>new Error(tr("日期、提醒或计划有变化，请刷新后核对。","Times, reminders or plan changed. Refresh before continuing."));
export async function linkCalendar(t:Item,entry:Entry|undefined,slot:Slot,accept:(b:Board,t:Item)=>boolean){
 const id=t.id;
 const check=async()=>{
  const [raw,stored,mode,ticket]=await Promise.all([nt.data(),currentEntries(id),readMode(),readDragTicket()]);
  const b=new Board(raw),task=b.tasks.get(id);
  if(mode!=="sync"||ticket||!task||!accept(b,task)||protectedNative(b,task)||facts(task)!==facts(t))throw stale();
  if(entry?(!matches(stored.find(x=>x.key===entry.key)?.value,entry.value)||pendingSlot(entry.value)):stored.length)throw stale();
  if(entry&&await priorSegmentMark(id,entry.key))throw Error(tr("该段有完成记录，保留在插件中，请先核对分段进度。","Check existing segment progress first."));
  if(await priorSegmentMark(id,"native:"+id))throw Error(tr("已有原生段完成记录，请先核对。","Check existing calendar progress."));
  return task;
 };
 await check();
 if(slot.to==="24:00")throw Error(tr("原生日历不支持 24:00，请调整结束时间或使用仅插件计划。","Native calendar cannot use 24:00."));
 const now=new Date();
 if(slot.day<dateOf(now)||slot.day===dateOf(now)&&slot.to<=time(now.getHours()*60+now.getMinutes()))throw Error(tr("此段已结束，不能覆盖真实截止。可切回仅插件计划。","This block is in the past."));
 const same=planMatchesNative(t,slot);
 if(same||entry||t.start||t.due){
  const old=[t.start&&[t.start,t.start_time].filter(Boolean).join(" "),t.due&&[t.due.date,t.due.time].filter(Boolean).join(" ")].map(x=>x||"—").join(" → ");
  const prompt=tr("联动这段与原生日历？","Link this block to the calendar?")+"\n"+t.title+"\n"+old+"\n→ "+slot.day+" "+slot.from+"–"+slot.to+"\n"+
     tr("结束即真实截止。开始前不进「接下来」，相对提醒会跟随。原事项仅保留这一组起止时间，其他插件分段不受影响。","End becomes the deadline. Relative reminders follow. Only one native span per task.");
  if(!await nt.ui.confirm(prompt))return false;
 }
 const live=await check();
 if(!same){
   try{await nt.apply([{op:"task.update",id,start:slot.day,start_time:slot.from,due:{...live.due,date:slot.day,time:slot.to}}])}catch{/* Always read back before removing the old plan. */}
 }
 const saved=(await nt.data()).tasks.find(x=>x.id===id);
 if(!saved||!planMatchesNative(saved,slot)||facts(saved)!==facts({...live,start:slot.day,start_time:slot.from,due:{...live.due,date:slot.day,time:slot.to}})){
   throw Error(tr("日历时间或提醒未核实，保留原计划。请先刷新检查，避免重复写入。","Calendar or reminders not confirmed. Review before retrying."));
 }
 if(entry){
   const problem=()=>Error(tr("日历已写入，原计划清理未确认，请刷新核对。","Calendar updated. Check the old plan."));
   if(!matches(await nt.storage.get(entry.key),entry.value))throw problem();
   try{await nt.storage.remove(entry.key)}catch{}
   if((await nt.storage.get(entry.key))!=null)throw problem();
 }
 return true;
}

