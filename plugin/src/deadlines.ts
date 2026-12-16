import { type Board, type Item, dateOf, esc, time, tr } from "./data";

const byId=(id:string)=>document.getElementById(id)!;
const band=byId("dueBand") as HTMLDetailsElement;
let dated:Item[]=[];
const flag=`<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/></svg>`;
const dueTitle=(t:Item)=>tr("截止 ","Due ")+(t.due?.time??tr("当天","on the day"));

export function dueFlag(t:Item,day:string){
  if(!t.due||t.due.date!==day)return "";
  const tip=esc(dueTitle(t));
  return `<span class="dueFlag" title="${tip}" role="img" aria-label="${tip}">${flag}</span>`;
}
export function drawDeadlines(b:Board,visible:Item[],ids:Set<string>,day:string){
  if(band.dataset.day!==day){band.open=false;band.dataset.day=day}
  dated=visible.filter(t=>t.due?.date===day).sort((a,b)=>(a.due?.time??"24:00").localeCompare(b.due?.time??"24:00"));
  band.hidden=dated.length===0;
  if(!dated.length)band.open=false;
  const visibleRows=dated.filter(t=>!ids.has(t.id)), marked=dated.length-visibleRows.length;
  byId("dueMarked").hidden=!marked;
  byId("dueMarked").textContent=tr(marked+" 项已在上方或时间轴上标明",marked+" already marked above or on the timeline");
  byId("deadlines").innerHTML=visibleRows.map(t=>{
    const due=t.due?.time??tr("当日","Day"), name=t.folder_id?b.folders.get(t.folder_id)?.name:b.path(null);
    const hint=esc([tr("打开原事项","Open original task"),day,dueTitle(t),t.title,b.path(t.folder_id)].join(" · "));
    return `<button class="deadline" data-id="${esc(t.id)}" data-open title="${hint}" aria-label="${hint}">
      <time>${esc(due)}</time><strong>${esc(t.title)}</strong><span class="origin">${esc(name||"")}</span>
    </button>`;
  }).join("");
  byId("deadlines").hidden=!visibleRows.length;
}
// Re-evaluate the clock without replacing focused rows or changing disclosure state.
export function refreshOverdue(now:Date){
  const day=band.dataset.day;
  if(!day||!dated.length)return;
  const localDay=dateOf(now), clock=time(now.getHours()*60+now.getMinutes());
  const late=new Set(dated.filter(t=>day<localDay||(day===localDay&&t.due?.time&&t.due.time<clock)).map(t=>t.id));
  const prefix=day===localDay?tr("今日截止","Due today"):day.slice(5).replace("-","/")+tr(" 截止"," due");
  byId("dueLabel").textContent=prefix+" "+dated.length;
  byId("dueLate").textContent=late.size?tr("已逾期 "+late.size,late.size+" overdue"):"";
  byId("dueLate").hidden=late.size===0;
  document.querySelectorAll<HTMLElement>(".deadline,.dueFlag").forEach(node=>{
    const id=node.closest<HTMLElement>("[data-id]")?.dataset.id;
    node.classList.toggle("late",!!id&&late.has(id));
  });
}
