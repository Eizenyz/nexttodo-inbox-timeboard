import {planMatchesNative} from "./place-mode";
import { Board, today, plus, tr, esc, type Item, type Scope } from "./data";
import { type Plans, type Entry, planDay, validPlan, slotOf, pendingSlot, taskForKey, ordered, onDay, loose, dated, entries } from "./meta";

// Missing, ended and inaccessible tasks are excluded. No migration on read.
async function readEntries(ids:Set<string>,partial=false):Promise<{plans:Plans;unavailable:number}>{
  const plans:Plans=new Map();let unavailable=0;
  const keys=(await nt.storage.keys()).map(key=>({key,id:taskForKey(key)}))
    .filter((k):k is {key:string;id:string}=>!!k.id&&ids.has(k.id));
  for(let n=0;n<keys.length;n+=24){
    await Promise.all(keys.slice(n,n+24).map(async ({id,key})=>{
      let value:unknown;try{value=await nt.storage.get(key)}catch(e){if(!partial)throw e;unavailable++;return}
      if(!validPlan(value)){if(partial)unavailable++;return}
      const group=plans.get(id);
      if(group)group.push({key,value});else plans.set(id,[{key,value}]);
    }));
  }
  for(const all of plans.values())all.sort(ordered);
  return {plans,unavailable};
}
export const readPlans=async(b:Board)=>(await readEntries(new Set(b.tasks.keys()))).plans;
export const currentEntries=async(id:string)=>entries((await readEntries(new Set([id]))).plans,id);
export const showCalendarPlan=(t:Item,value:Entry["value"])=>{
  const pending=pendingSlot(value);return !pending||!planMatchesNative(t,pending);
};
export async function readComparisonPlans(b:Board){
  const {plans,unavailable}=await readEntries(new Set(b.tasks.keys()),true);
  const visible:Plans=new Map();
  for(const [id,rows] of plans){
    const t=b.tasks.get(id);if(!t)continue;
    const keep=rows.filter(x=>showCalendarPlan(t,x.value));
    if(keep.length)visible.set(id,keep);
  }
  return {plans:visible,unavailable};
}
export type Mode="plan"|"inbox"|"roll";
// A native date is a read-only reason to show an item, never a new plan record.
export function automatic(t:Item,day:string){
  return t.start===day||t.due?.date===day;
}
export function planReason(t:Item,plans:Plans,day:string){
  const reasons:string[]=[];
  if(t.start===day)reasons.push(tr("开始","Starts"));
  if(t.due?.date===day)reasons.push(tr("截止","Due"));
  const count=onDay(plans,t.id,day).filter(p=>slotOf(p.value)).length;
  if(count)reasons.push(count===1?tr("计划时段","Time block"):tr(count+" 段计划",""+count+" time blocks"));
  if(dated(plans,t.id,day))reasons.push(tr("手选","Chosen"));
  return reasons.join(" · ");
}
export function planButton(t:Item,mode:Mode,plans:Plans,day:string,previous?:Entry){
  const now=today(), here=onDay(plans,t.id,day).length>0, date=dated(plans,t.id,day);
  const remove=mode==="plan", roll=mode==="roll", move=loose(plans,t.id).length>0;
  const auto=automatic(t,day);
  if(remove&&!date||!remove&&!roll&&auto)return "";
  const name=remove?(auto?tr("取消手选","Unchoose"):tr("移出","Remove")):roll?tr("挪到今天","Move to today"):here?tr("已加入","Added"):
    move?(day===now?tr("挪到今天","Move to today"):tr("挪到当天","Move here")):
    day===now?tr("今天做","Do today"):tr("当天做","Do that day");
  const target=remove?tr("只移除日期标记；保留所有时间块和原事项","Clear the date-only plan; keep all time blocks and the original task"):
    roll?tr("移到今天：","Move to today: ")+planDay(previous?.value):
    day;
  return `<button class="plan-action" data-plan="${remove?"remove":roll?"roll":"assign"}" ${previous?`data-key="${esc(previous.key)}"`:""}
    title="${esc(target)}" aria-label="${esc(name+" · "+t.title)}" ${here&&!remove?"disabled":""}>${name}</button>`;
}
export function planView(b:Board,scope:Scope,plans:Plans,day:string,render:(t:Item,mode:Mode,entry?:Entry)=>string){
  // The standalone plan spans projects. An embedded folder view stays in its own subtree.
  const selected=nt.context.place==="view"?scope:null;
  const items=b.group(selected).flatMap(g=>g.items);
  const todayItems=items.filter(t=>automatic(t,day)||onDay(plans,t.id,day).length>0);
  const shown=new Set(todayItems.map(t=>t.id));
  const now=today(), yesterday=plus(now,-1);
  const label=day===now?tr("今天","Today"):day===plus(now,1)?tr("明天","Tomorrow"):day.slice(5).replace("-","/");
  const content=todayItems.map(t=>render(t,"plan")).join("")||
    `<div class="plan-empty"><p>${esc(label)}${tr("还没有计划"," · No tasks planned")}</p>
      <button data-browse>${tr("从收集箱添加","Choose from inbox")}</button></div>`;
  if(day!==now)return {content,count:todayItems.length};
  const carry=(id:string,title:string,group:Array<{t:Item;entry:Entry}>)=>{
    if(!group.length)return "";
    const keep=(document.getElementById(id) as HTMLDetailsElement|null)?.open;
    return `<details id="${id}" class="carry" ${keep?"open":""}><summary>${title}<span>${group.length}</span></summary>
      ${group.map(({t,entry})=>render(t,"roll",entry)).join("")}</details>`
  };
  // One rollover row per original task, showing the next unfinished old plan.
  const outstanding=items.filter(t=>!shown.has(t.id)).flatMap(t=>{
    const entry=entries(plans,t.id).filter(e=>planDay(e.value)!<now).at(-1);
    return entry?[{t,entry}]:[];
  });
  const prior=outstanding.filter(({entry})=>planDay(entry.value)===yesterday);
  const older=outstanding.filter(({entry})=>planDay(entry.value)!<yesterday).sort((a,b)=>ordered(b.entry,a.entry));
  return {count:todayItems.length,content:content+
    carry("yesterday",tr("昨日未完","Unfinished yesterday"),prior)+
    carry("older",tr("更早未完","Earlier unfinished"),older)};
}
