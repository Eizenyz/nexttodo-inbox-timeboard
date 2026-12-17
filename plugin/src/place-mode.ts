import { Board, dateOf, time, tr, type Item } from "./data";
import { matches, planDay, slotOf, taskForKey, type Plan } from "./meta";
import { nativePreview, nativeReadBack } from "./native";

export type PlaceMode="native"|"plugin"|"sync";
export const modeKey="arrange-mode:v1";
export const readMode=async():Promise<PlaceMode>=>{
  const v=await nt.storage.get(modeKey);
  return v==="sync"?"sync":v===null||v===undefined||v==="native"?"native":"plugin";
};
export const nativeDates=(t:Item)=>!!(t.start||t.start_time||t.due||t.due_after||t.start_reminders?.length);
type NativeResult={kind:"native"|"past"|"skip"|"fallback"|"unknown"|"stale";note:string};
export type Promotion={key:string;before:Plan;pending:Plan};
const note=(kind:NativeResult["kind"],zh:string,en:string):NativeResult=>({kind,note:tr(zh,en)});

export async function placeNative(id:string,target:Plan,accept:(b:Board,t:Item)=>boolean,promote?:Promotion):Promise<NativeResult>{
  const slot=slotOf(target), date=planDay(target)!;
  const dateDenied=()=>{
    const now=new Date(), clock=time(now.getHours()*60+now.getMinutes()), today=dateOf(now);
    return date<today||(slot&&date===today&&slot.from<=clock);
  };
  const stale=()=>note("stale","原计划已变化，未移动或写入。请刷新核对。","The stored plan changed. Nothing moved or written. Refresh to check.");
  const denied=()=>note("skip","不符合原生写入条件，已保留为插件计划","Not eligible for a native write; kept as a plugin plan");
  let task:Item|undefined;
  if(slot?.to==="24:00")return note("skip","原生日历不支持 24:00，已保留为插件计划","Native calendar does not accept 24:00; kept as a plugin plan");
  const load=async(expected?:Plan)=>{
    const [data,keys,mode,value]=await Promise.all([nt.data(),nt.storage.keys(),readMode(),promote?nt.storage.get(promote.key):undefined]);
    const b=new Board(data);task=b.tasks.get(id);
    const own=keys.filter(key=>taskForKey(key)===id);
    if(promote&&!matches(value,expected))return stale();
    if(!task||!accept(b,task))return note("skip","事项已变化，本次只保留插件计划","Task changed; kept as a plugin plan");
    if(mode==="plugin")return note("skip","已保留为插件计划","Kept as a plugin plan");
    if(b.shared(task.folder_id))return note("skip","共享事项不自动写原生，已保留为插件计划","Shared task; kept as a plugin plan");
    if(nativeDates(task))return note("skip","原事项已有日期，已保留为插件计划","Original already has dates; kept as a plugin plan");
    if(promote?own.length!==1||own[0]!==promote.key:own.length>0)
      return note("skip","该事项已有其他计划，本次仅保存到插件","Existing plans are present; kept as a plugin plan");
    const check=nativePreview(task,target,slot?"span":"due");
    if("reason" in check||!check.changed)return denied();
    return check;
  };
  let preview;
  try{
    preview=await load(promote?.before);
    if("kind" in preview)return preview;
    if(dateDenied())return note("past","过去的日期或时段，已保留为插件计划","Past date or time; kept as a plugin plan");
    if(promote){
      // Create a durable no-retry record before apply. Coordinates of the old plan are unchanged.
      if(!matches(await nt.storage.get(promote.key),promote.before))return stale();
      await nt.storage.set(promote.key,promote.pending);
      preview=await load(promote.pending);
      if("kind" in preview)return preview;
      if(dateDenied())return note("fallback","目标时间已过去，原计划保留","Target is now in the past; original plan kept");
    }
  }catch{return note("fallback","未能检查原事项，已保留为插件计划","Could not check the original; kept as a plugin plan")}
  let definite=false;
  try{await nt.apply([preview.op])}catch(e){
    definite=["invalid","forbidden","too_fast","conflict","not_found"].includes((e as {code?:string}|null)?.code??"");
  }
  for(let i=0;i<2;i++){
    try {
      const actual=(await nt.data()).tasks.find(t=>t.id===id);
      if(actual&&nativeReadBack(actual,preview.desired))
        return note("native","已写入原生日历","Written to native calendar");
      // A confirmed rejection permits a soft fallback if the exact original time is not there.
      // A successful call with nonmatching read-back is not safe to duplicate or retry.
      if(definite&&actual&&!nativeDates(actual))return note("fallback","原生未写入，已保留为插件计划","Native write did not take effect; kept as a plugin plan");
    }catch{/* A disconnected bridge cannot verify what happened. */}
  }
  if(definite)return note("fallback","原生拒绝写入，已保留为插件计划","Native write was refused; kept as a plugin plan");
  return note("unknown","尚未确认原生写入；先核对，避免重复","Native write unconfirmed; check before creating a duplicate");
}
export function planMatchesNative(t:Item,target:Plan){
  const day=planDay(target),slot=slotOf(target);
  return !!t.due&&t.due.date===day&&(!slot?!t.due.time:
    t.start===day&&t.start_time===slot.from&&t.due.time===slot.to);
}