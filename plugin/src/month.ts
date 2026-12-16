import { dateOf, plus, today, tr, esc, type Item } from "./data";
import { entries, planDay, slotOf, type Plans } from "./meta";

type Summary={t:Item;times:string[];loose:boolean;due:boolean};
const fullDate=(d:string)=>new Date(d+"T12:00:00");
const monthLabel=(d:string)=>fullDate(d).toLocaleDateString(tr("zh-CN","en-US"),{year:"numeric",month:"long"});
export const monthOf=(d:string)=>d.slice(0,7)+"-01";
export const monthCaption=monthLabel;
export function monthStep(base:string,by:number){
  const date=fullDate(monthOf(base));date.setMonth(date.getMonth()+by);return dateOf(date);
}
export function renderMonth(items:Iterable<Item>,plans:Plans,month:string,selected:string){
  const now=today(), next=monthStep(month,1), end=plus(next,-1);
  // The public host SDK does not expose week-start preference.
  const first=plus(month,-((fullDate(month).getDay()+6)%7));
  const past=plus(end,(7-fullDate(end).getDay())%7+1);
  const index=new Map<string,Map<string,Summary>>();
  const event=(d:string,t:Item)=>{
    if(d<first||d>=past)return;
    let byTask=index.get(d);
    if(!byTask){byTask=new Map();index.set(d,byTask)}
    let data=byTask.get(t.id);
    if(!data){data={t,times:[],loose:false,due:false};byTask.set(t.id,data)}
    return data;
  };
  for(const t of items){
    for(const p of entries(plans,t.id)){
      const slot=slotOf(p.value);
      const data=event(planDay(p.value)!,t);
      if(data){if(slot)data.times.push(slot.from);else data.loose=true}
    }
    if(t.due){const data=event(t.due.date,t);if(data)data.due=true}
  }
  const cells:string[]=[];
  for(let d=first;d<next||cells.length%7!==0;d=plus(d,1)){
    const rows=Array.from(index.get(d)?.values()??[]).sort((a,b)=>
      (a.times[0]??a.t.due?.time??"").localeCompare(b.times[0]??b.t.due?.time??"")||a.t.title.localeCompare(b.t.title));
    const count=rows.filter(x=>x.loose||x.times.length).length, due=rows.filter(x=>x.due).length;
    const countText=tr("计划 ","Planned ")+count+" · "+tr("原截止 ","Deadline ")+due;
    const tip=[d,countText,...rows.map(a=>a.t.title+
      (a.loose?tr(" · 不定时"," · Date only"):"")+(a.times.length?" · "+a.times.join(", "):"")+
      (a.due?tr(" · 原截止"," · Native deadline")+(a.t.due?.time?" "+a.t.due.time:""):"")+
      (a.t.start===d&&a.t.start_time&&a.t.due?.date===d&&a.t.due.time&&a.t.start_time<a.t.due.time?tr(" · 原生 "," · Native ")+a.t.start_time+"–"+a.t.due.time:""))].join("\n");
    const highlights=rows.slice(0,2).map(a=>{
      const plan=a.loose||a.times.length>0;
      // One row per original task/day, even when both types apply or there are many blocks.
      return `<span class="monthItem ${plan?"monthPlan":""} ${a.due?"monthDue":""}">
        ${plan?'<i class="planType"></i>':""}${a.due?'<i class="dueType"></i>':""}
        <span>${esc(a.t.title)}</span>${a.times.length>1?`<b>×${a.times.length}</b>`:""}
      </span>`;
    }).join("");
    cells.push(`<button type="button" class="monthCell${d<month||d>=next?" offMonth":""}${d===selected?" selected":""}" data-day="${d}"
      ${d===now?'aria-current="date"':""} aria-label="${esc(d+" · "+countText)}" title="${esc(tip)}">
      <time datetime="${d}">${Number(d.slice(8))}</time>
      <span class="monthCounts" aria-hidden="true">${count?`<span class="monthPlan">${tr("计划","P")} ${count}</span>`:""}${due?`<span class="monthDue">${tr("截止","D")} ${due}</span>`:""}</span>
      <span class="monthRows" aria-hidden="true">${highlights}${rows.length>2?`<small>+${rows.length-2}</small>`:""}</span>
    </button>`);
  }
  const week=tr("一 二 三 四 五 六 日","Mon Tue Wed Thu Fri Sat Sun").split(" ");
  return `<div class="monthLegend">
      <span><i class="planType"></i>${tr("计划","Plan")}</span><span><i class="dueType"></i>${tr("原截止","Native deadline")}</span>
      <small>${tr("点击日期返回日视图","Select a date to open day view")}</small>
    </div>
    <div class="monthWeek" aria-hidden="true">${week.map(d=>`<span>${d}</span>`).join("")}</div>
    <div id="monthGrid">${cells.join("")}</div>`;
}
