import {linkCalendar} from "./link-calendar";
import {weekView} from "./week2";
import {allowSlot} from "./calendar-gaps2911";
import "./style.css";
import {garden,gardenTone,ink} from "./garden";
import {freeTimes,stillFree,validGapMinutes} from "./calendar-gaps2911";
import {actualTrack} from "./calendar-actual2911";
import {cardProgress} from "./card24";
const paintCards=cardProgress();
import "./capture-desk.css";
import {installFocus,focusAction} from "./focus-ui";
import {placeNative, readMode, modeKey, nativeDates, planMatchesNative, type PlaceMode, type Promotion} from "./place-mode";
import {commitNativeDrag, dragReviewText, nativeSpan, protectedNative, readDragTicket, reviewDrag, type DragSource, type Ticket} from "./native-drag";
import {nativePreview, nativeReadBack, nativeCaption, nativeConfirmText, spanChoice, dueChoice, type NativeMode} from "./native";
import {monthOf,monthStep,monthCaption,renderMonth} from "./month";
import {finishPolicy,finishSegmentTask,pendingCompletion,type FinishResult} from "./stage-completion";
import {checked as stageChecked,doneCount,formatStageTime,markStage,orphanMarks,readDayProgress,readTaskProgress,priorSegmentMark,sameMarks,stagesFor,writeTaskProgress,type DayProgress,type Mark,type Stage} from "./progress";
import { dueFlag, drawDeadlines, refreshOverdue } from "./deadlines";
import { automatic, planReason, readPlans, showCalendarPlan, currentEntries, planButton, planView, type Mode } from "./plans";
import { planDay, slotOf, validDay, validPlan, matches, duration, slotAt, newSlotKey, freeKey, entryByKey, entries, dated, loose, preferred, bare, pastSlot, pendingSlot, sameTime, type Plans, type Plan, type Entry, type Slot } from "./meta";
import type { NtError } from "@nexttodo/plugin";
import { Board, dateOf, today, plus, time, minutes, tr, dayIntervals, overlaps, lanes, originalPoint, esc, type Interval, type Item, type Scope, type NativePoint } from "./data";
const el=(id:string)=>document.getElementById(id)!;
const input=(id:string)=>el(id) as HTMLInputElement;
const btn=(id:string)=>el(id) as HTMLButtonElement;
const dialog=el("edit") as HTMLDialogElement;
const chooser=el("slotChooser") as HTMLDialogElement;
type BlockRef={id:string;key:string;expected?:Plan;native?:true};
const narrow=matchMedia("(max-width:760px)");
const paths={
  clock:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM12 7v5l3 2",prev:"M15 6l-6 6 6 6",next:"M9 6l6 6-6 6",
  down:"M6 9l6 6 6-6",add:"M5 12h14M12 5v14",close:"M6 6l12 12M18 6L6 18",
  refresh:"M20 8a9 9 0 10.3 7M20 3v6h-6",folder:"M3 5h7l2 2h9v12H3z",
  calendar:"M4 6h16v14H4zM4 10h16M8 4v4M16 4v4",
  drag:"M9 6h.1M9 12h.1M9 18h.1M15 6h.1M15 12h.1M15 18h.1"
};
const icon=(name:keyof typeof paths)=>`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==="drag"?3:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const label=(s:string)=>`title="${esc(s)}" aria-label="${esc(s)}"`;
const clockLabel=(day:string)=>day===today()?tr("今天","Today"):day===plus(today(),1)?tr("明天","Tomorrow"):day.slice(5).replace("-","/");
const px=96/60;
const actual2911=actualTrack(btn("actualToggle2911"),el("actualTrack2911"),el("actualSummary2911"),px);
let calendar:"day"|"month"="day", month=monthOf(today()), draftDue:string|undefined, composing=false;
let left:"plan"|"inbox"="plan", plans:Plans=new Map(), rawPlans:Plans=new Map(), lastToday=today();
const listScroll={plan:0,inbox:0};
let compact:"tasks"|"schedule"="tasks", timelinePainted:string|undefined;
const timelineScroll=new Map<string,number>();
let periods:Interval[]=[];
function conflictText(busy:Interval[], key:string|undefined, id:string, from:number, to?:number) {
  const matches=overlaps(busy,key,id,from,to);
  if(!matches.length)return "";
  const first=matches[0].t.title;
  const title=Array.from(first).slice(0,18).join("")+(Array.from(first).length>18?"…":"");
  return tr("时间重叠：","Overlap: ")+title+(matches.length>1?tr(" 等 "+matches.length+" 项"," + "+(matches.length-1)):"");
}
function origin(t:Item,b:Board){
  const name=t.folder_id?b.folders.get(t.folder_id)?.name:undefined;
  return `<span class="origin">${esc(name||b.path(t.folder_id)||tr("其他项目","Other"))}</span>`
}
let board:Board|undefined, scope:Scope|undefined, day=today(), editing:Item|undefined;
let writing=false, loadId=0, repaint=false, first=true;
let mode:PlaceMode="plugin", modeReady=false, modeUpdating=false, modeLoadFailed=false;
type Recovery={id:string;target:Plan;prior?:Entry;drag?:Ticket};
const dismissedReviews=new Set<string>();
const reviewOf=(id:string,key:string,value:Plan):Recovery|undefined=>{
  const target=pendingSlot(value);return target?{id,target,prior:{key,value}}:undefined;
};
const coords=(p:Plan)=>planDay(p)+" "+slotOf(p)?.from+"–"+slotOf(p)?.to;
const reviewCaption=(r:Recovery)=>r.prior?
  tr("尚未确认原生写入；原时段仍保留在插件：","Native write not confirmed. Original slot retained in the plugin: ")+
  coords(r.prior.value)+tr("。先核对，不会自动重试。",". Check first; no automatic retry."):
  tr("尚未确认原生写入；先核对，避免重复","Native write unconfirmed; check before creating a duplicate");
let recovery:Recovery|undefined;
let latestNativeResize:{day:string;text:string}|undefined, nativeResizeStatusTimer:number|undefined;
let restore:{key:string;before?:Plan;after?:Plan;copy?:boolean}|undefined;
let copyOffer:BlockRef|undefined, choosing:string|undefined, locatedKey:string|undefined;
let locationRequest=0, highlightTimer:number|undefined;
let editingEntry:Entry|undefined, copying=false, addingStage=false, editingPoint:NativePoint|undefined;
let stages=new Map<string,Stage[]>(), progress:DayProgress=new Map();
let progressDay:string|undefined, progressPending:string|undefined, progressSerial=0, progressFailed:string|undefined;
let stageChooser:string|undefined;
let finishFeedback:{id:string,result:FinishResult}|undefined;
let pendingFinish:string|undefined;
const openLabel=()=>tr("打开原事项","Open original task");
const pointAction=()=>tr("排计划时段","Schedule a time block");
function schedulablePoint(b:Board,t:Item,d:string){
  return !t.due&&!protectedNative(b,t)&&scoped(b,t)?originalPoint(t,d):undefined;
}
const scoped=(b:Board,t:Item)=>nt.context.place!=="view"||!scope||b.parents(t.folder_id).some(f=>f.id===scope);
function show(s:string,undo=false,view?:BlockRef,pending?:Recovery){
  recovery=pending;
  el("recoverNative").hidden=!pending;
  el("recoverNative").textContent=pending?.prior||pending?.drag?tr("核对原生日历","Check native calendar"):tr("核对并保留","Check and keep");
  copyOffer=view;
  el("viewSlot").hidden=!view;
  el("viewSlot").textContent=view?.expected&&!slotOf(view.expected)?tr("查看当天","View day"):tr("查看这段","Show block");
  el("message").textContent=s;
  el("undo").hidden=!undo;
  el("notice").hidden=false;
}
function failure(err:unknown) {
  const code=(err as NtError)?.code;
  show(code==="forbidden"?tr("无法修改该事项，请检查权限。","This item is read-only."):
    code==="too_fast"?tr("操作太快，稍后再试。","Too many edits. Please retry shortly."):
    code==="invalid"?tr("时间不符合该事项的规则。","This time is invalid for the task."):
    tr("操作未完成，请刷新后查看原事项。","Could not complete the action. Refresh and check the task."));
}
function init(){
  document.documentElement.lang=tr("zh-CN","en");
  gardenTone();garden("boardFocusRail");
  for(const [id,key,name] of [
    ["add","add",tr("添加事项","Add task")],["refresh","refresh",tr("刷新","Refresh")],
    ["prev","prev",tr("前一天","Previous day")],["next","next",tr("后一天","Next day")],
    ["entryDueClear","close",tr("清除截止","Clear deadline")],
    ["close","close",tr("取消","Cancel")],["chooserClose","close",tr("关闭","Close")],["dismiss","close",tr("关闭","Close")]
  ] as const){el(id).innerHTML=icon(key);el(id).title=name;el(id).setAttribute("aria-label",name)}
  el("today").textContent=tr("今天","Today");el("daylabel").textContent=tr("不定时","Any time");
  el("allProjects").textContent=tr("全部项目","All projects");

  el("entry").setAttribute("aria-label",tr("快速添加","Quick add"));
  el("viewModes").setAttribute("aria-label",tr("日历视图","Calendar view"));
  el("compactViews").setAttribute("aria-label",tr("工作区","Workspace"));
  el("compactTasks").textContent=tr("事项","Tasks");
  el("compactSchedule").textContent=tr("日程","Schedule");
  el("quickArrange").setAttribute("aria-label",tr("快捷安排","Schedule shortcuts"));
  el("dayMode").textContent=tr("日","Day");el("monthMode").textContent=tr("月","Month");
  el("undo").textContent=tr("撤销","Undo");
  el("findGap2911").textContent=tr("找空档","Find free time");
  el("gapMinutesLabel2911").textContent=tr("需要多少分钟？","Minutes needed");
  el("gapHint2911").textContent=tr("仅新增插件计划；原事项、提醒和已有时段不变。","Adds a plugin plan only. Original tasks, reminders and existing blocks are unchanged.");
  el("recoverNative").textContent=tr("核对并保留","Check and keep");
  el("viewSlot").textContent=tr("查看这段","Show block");

  el("caption").textContent=tr("点原生块打开原事项 · Ctrl 拖动给同一事项加段","Open native blocks in NextTodo · Ctrl-drag to add a segment");
  el("hours").innerHTML=Array.from({length:25},(_,i)=>`<div class="hour" data-hour="${i}" style="top:${i*96}px"><span>${time(i*60)}</span></div>`).join("");
}
// Timed plugin blocks only: selected date (including history) plus active dates.
function clockEntries(id:string){
  const now=today();
  return entries(plans,id).filter(e=>{
    const slot=slotOf(e.value);
    return slot&&(slot.day===day||slot.day>=now);
  }).sort((a,b)=>{
    const rank=(e:Entry)=>{const d=planDay(e.value);return d===day?0:d===now?1:2};
    return rank(a)-rank(b);
  });
}
function renderTask(t:Item,depth:number,mode:Mode="inbox",previous?:Entry){
  const lock=board!.reason(t), due=t.due, pre=board!.pending(t.id);
  const all=entries(plans,t.id), choices=clockEntries(t.id), prior=previous??choices[0]??preferred(plans,t.id,day), plan=prior?.value, assigned=planDay(plan), slot=slotOf(plan);
  const count=choices.length, multi=count>1&&!previous;
  const former=assigned&&(mode==="roll"||(mode==="inbox"&&assigned!==day))?assigned:"";
  const project=mode!=="inbox"?board!.path(t.folder_id):"";
  const auto=automatic(t,day), reason=mode==="roll"?"":planReason(t,plans,day);
  const native=t.start?tr("原开始 ","Native start ")+clockLabel(t.start)+" "+(t.start_time??""):"";
  const details=[former,project,lock,native,pre?tr("等 "+pre+" 项","Waiting for "+pre):"",due?tr("截止 ","Due ")+clockLabel(due.date)+" "+(due.time??""):""].filter(Boolean).join(" · ");
  const start=multi?tr("已排 "+count+" 段",count+" blocks"):slot?(slot.day===day?"":clockLabel(slot.day)+" ")+(copying&&slot.day!==day?clockLabel(slot.day)+" ":"")+slot.from+"–"+slot.to:"";
  return `<div class="task row garden${ink(t.id)}${lock?" locked":""}" ${auto?'data-auto="true"':""} data-id="${esc(t.id)}" ${previous?`data-key="${esc(previous.key)}"`:""} ${!previous&&all.length>1?'data-multi="true"':""} style="--depth:${Math.min(depth,4)}">
    <button class="mainTask" data-open ${label(openLabel()+" · "+t.title+(!previous&&all.length>1?tr(" · 编辑或拖动现有时间块"," · Edit or drag an existing time block"):"")+(lock?" · "+lock:""))}>
      ${icon("drag")}<span class="title">${esc(t.title)}<small class="time24" hidden></small>${details||reason?`<small>${reason?`<span class="planReason">${esc(reason)}</span>`:""}${reason&&details?" · ":""}${esc(details)}</small>`:""}</span>
    </button>
    <button class="when" data-edit ${multi?'aria-haspopup="dialog"':""} ${lock?"disabled":""} ${label(lock||(multi?tr("选择时间块","Choose time block"):!prior?(nativeDates(t)?tr("加时段","Add block"):tr("安排","Schedule")):tr("编辑计划时段","Edit plan time"))+" · "+t.title+(start?" · "+start:""))}>${start?`<b>${esc(start)}</b>`:icon("clock")+(prior?"":`<span class="arrangeText">${(nativeDates(t)?tr("加时段","Add block"):tr("安排","Schedule"))}</span>`)}</button>
    ${dayProgressButton(t)}
    ${planButton(t,mode,plans,day,previous)}
  </div>`;
}
function draw(){
  if(!board)return;
  rememberTimeline();
  const b=board;
  stages=new Map([...b.tasks.values()].map(t=>[t.id,stagesFor(t,day,plans)]));
  requestProgress();
  drawMode();
  if(scope===undefined)scope=nt.context.place==="view"?nt.context.folder??null:b.inbox();
  const groups=b.group(scope), items=groups.flatMap(g=>g.items);
  const source=scope===null?tr("根目录","Root"):b.folders.get(scope)?.name??tr("文件夹已移除","Folder removed");
  el("scope").innerHTML=`<span>${esc(source)}</span>${nt.context.place==="view"?"":icon("down")}`;
  el("scope").title=tr("新事项归入：","Create task in: ")+(scope?b.path(scope):tr("根目录","Root"));
  btn("scope").disabled=nt.context.place==="view";
  el("count").textContent=String(items.length);
  input("title").setAttribute("aria-label",tr("新事项标题","New task title"));
  input("title").placeholder=b.locked(scope)?tr("此处只读","Read only"):tr("添加事项","Add a task");
  input("title").disabled=btn("start24").disabled=btn("add").disabled=btn("entryDue").disabled=btn("entryDueClear").disabled=b.locked(scope);
  drawDraftDue();
  const isPlan=left==="plan";
  const chosen=day.slice(5).replace("-","/");
  const weekday=new Date(day+"T12:00:00").toLocaleDateString(tr("zh-CN","en-US"),{weekday:"short"});
  el("compactContext").textContent=chosen+" "+weekday;
  const planTitle=day===today()?tr("今日计划","Today"):day===plus(today(),1)?tr("明日计划","Tomorrow"):tr("当日计划","Plan");
  el("planTab").textContent=planTitle+" · "+chosen;
  el("inboxTab").textContent=nt.context.place==="view"?tr("文件夹","Folder"):tr("收集箱","Inbox");
  el("planTab").setAttribute("aria-pressed",String(isPlan));
  el("inboxTab").setAttribute("aria-pressed",String(!isPlan));
  el("entry").hidden=isPlan;
  el("planSummary").hidden=false;
  el("planSummary").textContent=isPlan?(nt.context.place==="view"?source:tr("计划事项","Planned")):tr("未完成事项","Open tasks");
  el("hint").textContent=isPlan?
    tr("自动列出当天开始、截止和手选事项。点标题打开原事项。","Includes native starts, deadlines and chosen tasks. Click a title to open the original."):
    tr("首次拖放按右侧模式安排。点标题打开原事项。","First placement uses the selected mode. Click a title to open the original.");
  if(isPlan){
    const plan=planView(b,scope,plans,day,(t,mode,entry)=>renderTask(t,0,mode,entry));
    el("count").textContent=String(plan.count);
    el("list").innerHTML=plan.content;
  }else{
  el("list").innerHTML=groups.map(g=>{
    const names=b.parents(g.id).slice(b.parents(scope!).length).map(f=>f.name);
    const sub=names.length?`<h3>${icon("folder")}<span>${esc(names.join(" / "))}</span></h3>`:"";
    return sub+g.items.map(t=>renderTask(t,g.depth)).join("");
  }).join("")||`<p class="empty">${tr("还没有待办。在上方输入标题，按回车添加。","No open tasks. Type a title above and press Enter.")}</p>`;
  }
  paintCards();
  const inMonth=calendar==="month";
  actual2911.update(inMonth?undefined:day);
  const caption=inMonth?monthCaption(month):new Date(day+"T12:00:00").toLocaleDateString(tr("zh-CN","en-US"),{year:"numeric",month:"short",day:"numeric",weekday:"short"});
  const short=inMonth?caption:new Date(day+"T12:00:00").toLocaleDateString(tr("zh-CN","en-US"),{month:"short",day:"numeric",weekday:"short"});
  el("date").innerHTML=`<span class="dateFull">${esc(caption)}</span><span class="dateShort">${esc(short)}</span>${icon("down")}`;
  el("date").title=caption;
  el("date").setAttribute("aria-label",tr("选择日期：","Choose date: ")+caption);
  el("dayMode").setAttribute("aria-pressed",String(!inMonth));el("monthMode").setAttribute("aria-pressed",String(inMonth));
  for(const [id,title] of [["prev",inMonth?tr("上个月","Previous month"):tr("前一天","Previous day")],
    ["next",inMonth?tr("下个月","Next month"):tr("后一天","Next day")]] as const){
    el(id).title=title;el(id).setAttribute("aria-label",title);
  }
  el("allday").hidden=el("scroll").hidden=el("caption").hidden=inMonth;
  el("month").hidden=!inMonth;
  const visible=Array.from(b.tasks.values());
  if(inMonth){
    el("dueBand").hidden=true;
    el("month").innerHTML=renderMonth(visible,plans,month,day);
    decorateProgress();restoreTimeline();return;
  }
  const on=visible.filter(t=>t.start===day);
  periods=dayIntervals(visible,day,plans);
  const blocks=lanes(on,day,periods);
  const blockIds=new Set(blocks.map(row=>row.t.id));
  // A native deadline stamped on a matching plan stays on that exact block even if another slot follows.
  const flagKeys=new Map(blocks.map(row=>[row.t.id,row.key]));
  for(const row of blocks){
    if(!row.soft&&row.t.due?.date===day&&row.until!==undefined)flagKeys.set(row.t.id,row.key);
    if(row.soft&&row.t.start===day&&row.t.start_time===time(row.start)&&row.t.due?.date===day&&row.t.due.time&&row.until!==undefined&&time(row.until)===row.t.due.time)
      flagKeys.set(row.t.id,row.key);
  }
  const chips=visible.filter(t=>!blockIds.has(t.id)&&(t.start===day||dated(plans,t.id,day)||t.due?.date===day&&!t.due.time));
  drawDeadlines(b,visible,new Set([...blockIds,...chips.map(t=>t.id)]),day);
  el("chips").innerHTML=chips.map(t=>{
    const chosen=dated(plans,t.id,day);
    const edit=chosen&&!b.reason(t)&&scoped(b,t);
    const action=edit?tr("编辑计划日","Edit plan day"):openLabel();
    const kind=chosen?tr("计划","Plan"):t.due?.date===day&&!t.due.time?tr("原截止","Native deadline"):tr("原事项","Task");
    return `<button class="chip ${chosen?"soft":"native"}${locatedKey===(chosen?.key??"native:"+t.id)?" located":""}" data-id="${esc(t.id)}" data-key="${esc(chosen?.key??"native:"+t.id)}" ${edit?"data-edit":"data-open"} ${label(action+" · "+kind+" · "+t.title+" · "+b.path(t.folder_id))}><strong>${esc(t.title)}</strong>${dueFlag(t,day)}<small>${kind}</small>${origin(t,b)}</button>`;
  }).join("")||`<span class="emptyDayDrag">${tr("拖到这里，只安排日期","Drop here for a date-only plan")}</span><span class="emptyDayTap">${tr("未指定时间的事项显示在这里","Date-only tasks appear here")}</span>`;
  el("blocks").innerHTML=blocks.map(({t,start,end,col,cols,until,soft,key,originalStart})=>{
    const editable=soft&&!b.reason(t)&&scoped(b,t);
    const editableByKeys=editable&&!pendingSlot(entryByKey(plans,t.id,key)?.value);
    const motion=!soft&&until!==undefined&&modeReady&&mode!=="plugin"&&scoped(b,t)&&!!nativeSpan(t)&&!protectedNative(b,t);
    const canPull=until===undefined&&!!schedulablePoint(b,t,day);
    const kind=motion&&mode==="sync"?tr("已联动","Linked"):originalStart?tr("计划 · 原开始","Plan · Native start"):soft?tr("计划","Plan"):until===undefined?tr("原开始","Native start"):tr("原生日程","Native schedule");
    const stampTime=time(start)+(until===undefined?"":" – "+time(until));
    const deadline=t.due?.date===day?" · "+tr("截止 ","Due ")+(t.due.time??tr("当日","this day")):"";
    const nativeHint=soft||until===undefined?"":motion?
      tr("拖正文移动，拖上边改开始，拖下边改截止，松手即保存；Esc 取消；Ctrl+拖动另排一段","Drag the body to move the original. Drag the bottom to change the actual deadline. Release to save, Escape to cancel. Ctrl-drag adds a plan segment."):
      b.reason(t)||(!nativeSpan(t)?tr("仅支持移动当天完整时段","Only complete day ranges can be moved"):
      protectedNative(b,t)?tr("这段有共享或特殊规则，请在原事项调整。","Shared or special dates. Edit the original task."):
      tr("仅插件计划模式不移动原生日程，点开原事项可调整","Plugin-only mode does not move native ranges; open the original to edit"));
    const action=nativeHint||(editable?tr("编辑计划时段","Edit time block")+(editableByKeys?tr("；Shift + 空格可移动","; Shift + Space to move"):""):openLabel());
    const tip=[t.title,kind,stampTime,b.path(t.folder_id),action].join(" · ")+deadline;
    const pointTip=pointAction()+" · "+t.title+" · "+stampTime+" · "+
      tr("下拉或点击设置时长，只存计划，不设原事项截止","Pull down or click to set a duration without changing the original deadline");
    return `<article class="block garden${ink(t.id)} ${soft?"soft":"native"}${editable?"":" locked"} ${until===undefined?"point startPoint298":"span"}${locatedKey===key?" located":""}" data-id="${esc(t.id)}" data-key="${esc(key)}" ${motion?"data-native-motion":""} ${canPull?"data-point-arrange":""}
      style="top:${start*px}px;height:${(end-start)*px-3}px;left:calc(${100*col/cols}% + ${col?4:0}px);width:calc(${100/cols}% - ${col?8:4}px)">
      <button class="inner" ${editable?"data-edit":"data-open"} ${editableByKeys?'data-keys-move="true" aria-keyshortcuts="Shift+Space"':""} ${label(tip)}><span class="headline">${motion?`<span class="nativeGrip299" aria-hidden="true">${icon("drag")}</span>`:""}<strong>${esc(t.title)}</strong>${flagKeys.get(t.id)===key?dueFlag(t,day):""}</span><span class="kind">${kind}</span><span class="detail"><time>${stampTime}</time>${origin(t,b)}</span></button>
      ${stageControl(t,key)}
      ${motion||editableByKeys?`<button type="button" class="resize top202" data-top202 ${motion?"data-open":"data-edit"} ${label(tr("拖动上边调整开始时间","Drag top to change start")+" · "+t.title)}></button>`:""}
      ${editable?`<button class="resize" data-resize ${label(tr("调整计划时长","Resize plan")+" · "+t.title)}></button>`:""}
      ${motion?`<button type="button" class="resize nativeResize299" data-native-resize data-open ${label(tr("拖动底边调整真实截止，松手保存；原提醒按新截止计时","Drag the bottom to change the actual deadline and release to save. Existing due reminders follow the new deadline.")+" · "+t.title)}></button>`:""}
      ${canPull?`<button type="button" class="pointArrange298" data-point-plan ${label(pointTip)}>${pointAction()} <span aria-hidden="true">↕</span></button>`:""}
    </article>`;
  }).join("");
  decorateProgress();updateNow();
  if(narrow.matches)restoreTimeline();
  else if(first){
    const view=el("scroll"),now=new Date();
    const minute=day===today()?now.getHours()*60+now.getMinutes():periods[0]?.start??480;
    view.scrollTop=Math.max(0,15+minute*px-view.clientHeight*.38);first=false
  }
}
const timelineKey=()=>calendar==="month"?"m:"+month:day;
const timelineSurface=(key:string)=>el(key.startsWith("m:")?"month":"scroll");
function rememberTimeline(){
  if(!narrow.matches||compact!=="schedule"||!timelinePainted)return;
  const n=timelineSurface(timelinePainted);
  if(n.clientHeight)timelineScroll.set(timelinePainted,n.scrollTop);
}
function restoreTimeline(){
  if(!narrow.matches||compact!=="schedule")return;
  const key=timelineKey(), view=timelineSurface(key);
  if(!view.clientHeight)return;
  let at=timelineScroll.get(key);
  if(at===undefined){
    if(calendar==="month")at=0;
    else if(day===today()){
      const now=new Date();
      at=15+(now.getHours()*60+now.getMinutes())*px-Math.min(120,view.clientHeight*.30);
    }else at=15+(periods[0]?.start??480)*px-30;
  }
  view.scrollTop=Math.max(0,at);
  timelinePainted=key;
}
function switchCompact(next:"tasks"|"schedule"){
  if(next===compact)return;
  if(compact==="tasks")listScroll[left]=el("list").scrollTop;
  else rememberTimeline();
  compact=next;
  timelinePainted=undefined;
  el("board").dataset.compact=next;
  el("compactTasks").setAttribute("aria-pressed",String(next==="tasks"));
  el("compactSchedule").setAttribute("aria-pressed",String(next==="schedule"));
  if(next==="schedule")restoreTimeline();
  else el("list").scrollTop=listScroll[left];
}
function updateNow(){
  if(calendar==="month")return;
  const now=new Date();
  refreshOverdue(now);
  el("now").hidden=day!==dateOf(now);
  el("now").dataset.time=time(now.getHours()*60+now.getMinutes());
  el("now").style.top=(now.getHours()*60+now.getMinutes())*px+"px";
}
function applySnapshot(b:Board,snapshot:Plans):Recovery|undefined {
  board=b;focusClock.paintRail();rawPlans=snapshot;plans=new Map();
  let review:Recovery|undefined;
  for(const [id,list] of snapshot){
    const t=b.tasks.get(id);if(!t)continue;
    const shown=list.filter(({key,value})=>{
      const p=reviewOf(id,key,value);if(!p)return true;
      if(!review&&!dismissedReviews.has(key)&&scoped(b,t))review=p;
      // Suppress a retained old slot whenever this exact native target is visible.
      return showCalendarPlan(t,value);
    });
    if(shown.length)plans.set(id,shown);
  }
  return review;
}
async function refresh(){
  if(drag||writing||keyMove){repaint=true;return}
  const id=++loadId;
  try{
    const b=new Board(await nt.data());
    const [snapshot,pref,ticket]=await Promise.all([readPlans(b),readMode().catch(()=>null),readDragTicket().catch(()=>undefined)]);
    if(id!==loadId)return;
    if(drag||writing||keyMove){repaint=true;return}
    const current=today();
    if(current!==lastToday&&day===lastToday&&!dialog.open&&!chooser.open){
      day=current;listScroll.plan=0;if(left==="plan")el("list").scrollTop=0;
    }
    lastToday=current;
    if(!modeUpdating){mode=pref??"plugin";modeReady=pref!==null;modeLoadFailed=pref===null;}
    const review=applySnapshot(b,snapshot);
    draw();requestProgress(true);actual2911.invalidate();
    if(el("notice").hidden){
      if(ticket)show(dragReviewText(ticket),false,undefined,{id:ticket.source,target:ticket.slot,drag:ticket});
      else if(review)show(reviewCaption(review),false,undefined,review);
    }
  }catch(e){failure(e)}
}

// Single-key, compare-before-write: no native task timestamp or canonicalised
// reminder fields enter the conflict decision. Only this plugin key is changed.
const stale=()=>{
  if(dialog.open)dialog.close();
  show(tr("计划已变化或事项不可用，未覆盖。请刷新后重试。","Plan changed or task unavailable. Nothing overwritten. Refresh and retry."));
};
async function persist(key:string,value:Plan|undefined){
  if(value===undefined)await nt.storage.remove(key);
  else await nt.storage.set(key,value);
}
async function savePlan(t:Item,entry:Entry|undefined,target:Plan|undefined,source:"clock"|"pick"|"remove"|"roll"|"copy"|"recover"|"stage-native"|"stage"|"start-point"|"keyboard"|"free-gap"="clock",nativeSource?:Slot,point?:NativePoint,selectSaved=false,explicitLink=false){
  if(writing||drag||(target!==undefined&&!validPlan(target)))return;
  const anchored=source==="start-point", gap=source==="free-gap";
  const copying=source==="copy"||source==="stage-native", extra=copying||source==="stage"||anchored||gap, expected=entry?.value;
  if(target!==undefined)target=bare(target); // don't propagate rights to copies or new shapes
  const pending=entry&&reviewOf(t.id,entry.key,entry.value);
  if(pending){
    if(dialog.open)dialog.close();
    show(reviewCaption(pending),false,undefined,pending);return;
  }
  if(!explicitLink&&!extra&&sameTime(expected,target)){if(dialog.open)dialog.close();return}
  let key=extra?newSlotKey(t.id):entry?.key??freeKey(rawPlans,t.id);
  const started=today(), toDay=planDay(target), isClock=source==="clock"||source==="keyboard"||extra||source==="recover";
  const past=pastSlot(expected), toSlot=slotOf(target);
  const durable:Promotion|undefined=entry&&past&&toSlot&&source==="clock"?
    {key,before:past,pending:{day:past.day,from:past.from,to:past.to,pending:toSlot}}:undefined;
  const auto=modeReady&&mode==="native"&&target!==undefined&&(!entry||!!durable)&&(source==="clock"||source==="pick");
  const offerView=narrow.matches&&(source==="clock"||source==="pick");
  let keep:Recovery|undefined=source==="recover"&&target?{id:t.id,target}:undefined;
  let selected:BlockRef|undefined;
  writing=true;
  try{
    const live=new Board(await nt.data()), now=live.tasks.get(t.id);
    if(!now||!scoped(live,now)||(isClock&&live.reason(now))||
      (!isClock&&(started!==today()||started!==lastToday||toDay&&automatic(now,toDay)))){
      stale();return;
    }
    if(extra){
      const slot=slotOf(target), previous=nativeSource??slotOf(expected), native=nativeSpan(now);
      const anchor=point&&schedulablePoint(live,now,point.day);
      if(anchored&&(!anchor||anchor.from!==point?.from||now.folder_id!==t.folder_id)){stale();return}
      if(!slot||copying&&(!previous||duration(slot)!==duration(previous))){
        problem(tr("请选择具体时段，分段不能只记日期。","Choose a specific time range; a segment cannot be date-only."));return;
      }
      const all=await currentEntries(t.id);
      if(source==="stage-native"&&(!nativeSource||!sameTime(native,nativeSource))||
        source==="copy"&&(!entry||!matches(all.find(p=>p.key===entry.key)?.value,expected))){stale();return}
      const duplicate=all.find(p=>{const other=slotOf(p.value);return other?.day===slot.day&&other.from===slot.from});
      if(duplicate&&anchored){
        if(dialog.open)dialog.close();
        const review=reviewOf(t.id,duplicate.key,duplicate.value);
        if(review){show(reviewCaption(review),false,undefined,review);return}
        selected={id:t.id,key:duplicate.key,expected:duplicate.value};
        show(tr("此时已有计划，未重复新增。","A plan already exists here. No duplicate was added."),!!restore,selected);return;
      }
      if(native?.day===slot.day&&native.from===slot.from||duplicate){
        problem(tr("该事项在这个日期和时刻已有时间块，请换个开始时间。","This task already has a block at that date and start. Choose a different start."));return;
      }
    }else if((source==="keyboard"||source==="clock"&&toSlot&&originalPoint(now,toSlot.day))&&entry&&toSlot&&
      (slotOf(expected)?.day!==toSlot.day||slotOf(expected)?.from!==toSlot.from)){
      const already=(await currentEntries(t.id)).some(p=>{
        const at=slotOf(p.value);return p.key!==entry.key&&at?.day===toSlot.day&&at.from===toSlot.from;
      });
      if(already){problem(tr("该事项在这个时刻已经有另一段计划，未移动。","Another segment starts here. This block was not moved."));return}
    }
    if(!entry&&!extra&&target&&key.startsWith("plan:")&&await priorSegmentMark(t.id,key))key=newSlotKey(t.id);
    const before=extra?undefined:expected;
    if(!matches(await nt.storage.get(key),before)){stale();return}
    if(toSlot&&!gap&&!await allowSlot(toSlot,extra?undefined:entry?.key)){problem("未更改，时间冲突或日程已变化。");return}
    if(!matches(await nt.storage.get(key),before)){stale();return}
    const single=entries(rawPlans,t.id).length===(entry?1:0);
    const primary=nativeSpan(t);
    const sync=modeReady&&mode==="sync"&&toSlot&&(explicitLink||
      (single&&!copying&&(!primary||entry&&planMatchesNative(t,entry.value))&&(!extra||!entry&&!primary)));
    if(sync&&toSlot){
      if(gap&&!await stillFree(live,toSlot)){problem("空档已变化，请刷新。");return}
      try{
        if(!await linkCalendar(t,entry,toSlot,(b,x)=>scoped(b,x)&&(!dialog.open||editing?.id===t.id)))return;
      }catch(err){problem(err instanceof Error?err.message:"未能核对日历，请刷新。");return}
      if(dialog.open)dialog.close();
      restore=undefined;day=toSlot.day;calendar="day";
      el("undo").hidden=true;
      showNativeResizeSaved(toSlot,tr("已联动原生日历","Calendar linked"));
      return;
    }
    let nativeNote="";
    if(auto&&target){
      if(nativeDates(now))nativeNote=tr("原事项已有日期，本次只存插件","Original already has dates; plugin only");
      else if(!durable&&entries(rawPlans,t.id).length)nativeNote=tr("已有计划，只添加插件段","Earlier plans exist; added a plugin block");
      else{
        const result=await placeNative(t.id,target,(b,item)=>scoped(b,item)&&!b.reason(item),durable);
        nativeNote=result.note;
        if(result.kind==="native"){
          // Native dates are now the only schedule. No plan key, paired shadow, or plugin undo.
          if(dialog.open)dialog.close();
          restore=undefined;
          if(toDay){day=toDay;calendar="day";}
          const slot=slotOf(target);
          const success=nativeNote+(slot?" · "+slot.from+"–"+slot.to:"")+" · "+
            tr("撤销请用设置 → 改动记录","Undo in Settings → Change history");
          if(durable){
            const review=reviewOf(t.id,key,durable.pending)!;
            try{
              if(!matches(await nt.storage.get(key),durable.pending)){
                show(success+" · "+tr("旧计划已在别处变化，未清理那份改动。","The old plan changed elsewhere; that edit was not cleared."));return;
              }
              await persist(key,undefined);
              if(!matches(await nt.storage.get(key),undefined)){
                show(success+" · "+tr("旧计划记录有更新，请刷新核对。","The plan changed again. Refresh to check."));return;
              }
            }catch{
              show(success+" · "+tr("旧插件记录尚未清理，可核对后清理。","Check and clean up the retained plugin record."),false,undefined,review);return;
            }
          }
          const ref:BlockRef={id:t.id,key:"native:"+t.id,expected:target,native:true};
          if(selectSaved&&slot)selected=ref;
          show(success,false,offerView?ref:undefined);return;
        }
        if(result.kind==="unknown"){
          if(dialog.open)dialog.close();
          restore=undefined;
          const intent=durable?reviewOf(t.id,key,durable.pending)!:{id:t.id,target};
          show(reviewCaption(intent),false,undefined,intent);
          return;
        }
        if(result.kind==="stale"){stale();return}
        if(durable&&(result.kind==="fallback"||result.kind==="skip")){
          const actual=await nt.storage.get(key);
          if(matches(actual,durable.pending)){
            // Known rejection or aborted preflight: preserve the old location,
            // but disarm automatic retry.
            await persist(key,bare(durable.before));
            if(!matches(await nt.storage.get(key),bare(durable.before))){stale();return}
            if(dialog.open)dialog.close();
            restore=undefined;
            show(tr("原生未写入；原时段仍在插件（","Native calendar not written; the original slot remains in the plugin (")+
              coords(durable.before)+tr("）。可打开该段手动核对。","). Open the slot to review."));
            return;
          }
          if(!matches(actual,durable.before)){stale();return}
          if(result.kind==="fallback"){
            if(dialog.open)dialog.close();
            show(tr("未能检查原生写入条件，原时段未移动；刷新后可再核对。","Could not check native eligibility. The original slot did not move. Refresh to review."));return;
          }
        }
        if(result.kind==="past"&&toSlot)target={...toSlot,past:true};
        if(result.kind==="fallback")keep={id:t.id,target};
      }
    }
    if(anchored&&point){
      const latest=new Board(await nt.data()), item=latest.tasks.get(t.id);
      if(!item||item.folder_id!==t.folder_id||schedulablePoint(latest,item,point.day)?.from!==point.from){stale();return}
    }
    if(gap&&(!toSlot||!await stillFree(live,toSlot))){
      problem(tr("这个空档已经变化，未保存。请重新选择。","This time is no longer free; nothing was saved. Pick another."));
      if(dialog.open)void showGaps2911(true);return;
    }
    if(!matches(await nt.storage.get(key),before)){stale();return}
    await persist(key,target);
    if(dialog.open)dialog.close();
    restore=undefined;
    if(!matches(await nt.storage.get(key),target)){
      show(tr("保存后计划又有更新，请刷新查看。","Plan changed after saving. Refresh to check."));return;
    }
    restore={key,before,after:target,copy:extra};
    if(toDay&&!extra)day=toDay;
    const slot=slotOf(target);
    if((selectSaved||anchored)&&slot)selected={id:t.id,key,expected:target};
    const saved=slot?(extra?tr("已加一段（同一事项） ","Added a segment to this task "):tr("计划 ","Planned "))+(extra&&slot.day!==day?clockLabel(slot.day)+" ":"")+slot.from+"–"+slot.to:
      toDay?tr("计划日 ","Planned ")+toDay.slice(5).replace("-","/"):
      tr("已移除这段计划，其他时间块和原事项保留。","Removed this plan only; other blocks and the original task remain.");
    const warning=slot&&!gap?conflictText(dayIntervals(live.tasks.values(),slot.day,plans),key,t.id,minutes(slot.from),minutes(slot.to)):"";
    const where=anchored||gap||source==="keyboard"?tr(" · 仅改计划，原事项不变"," · Plan only; original task unchanged"):nativeNote?" · "+nativeNote:!copying&&target&&!entry?tr(" · 仅插件"," · Plugin only"):"";
    show(saved+where+(warning?" · "+warning:""),true,selected??(extra?{id:t.id,key}:offerView&&target?{id:t.id,key,expected:target}:undefined));
  }catch(e){
    if(gap&&dialog.open){problem(tr("未能核对或确认保存。请刷新查看计划后再重试。","Could not verify the schedule or save. Refresh and check plans before retrying."));return}
    if(durable){
      const pending=reviewOf(t.id,key,durable.pending)!;
      show(reviewCaption(pending),false,undefined,pending);
    }
    else if(keep){if(dialog.open)dialog.close();show(tr("未写入原生，暂时也没能保存计划。可以重新核对并保留。","Could not write the original or save the plan yet. Check and keep to recover."),false,undefined,keep);}
    else{if(dialog.open)dialog.close();failure(e)}
  }finally{writing=false;if(selected)void locateBlock(selected,false,true);else void refresh()}
}
function problem(message:string){
  if(dialog.open)el("warning").textContent=message;else show(message,!!restore,copyOffer,recovery);
}
async function undo(){
  const saved=restore;
  if(writing||drag||!saved)return;
  writing=true;
  try {
    const key=saved.key;
    if(!matches(await nt.storage.get(key),saved.after)){restore=undefined;stale();return}
    await persist(key,saved.before);
    restore=undefined;
    if(!matches(await nt.storage.get(key),saved.before)){
      show(tr("撤销后计划又有更新，请刷新查看。","Plan changed again. Refresh to check."));return;
    }
    if(locatedKey===key)locatedKey=undefined;
    if(!saved.copy)day=planDay(saved.before)??planDay(saved.after)??day;
    show(tr("已撤销上一次计划更改","Plan change undone"));
  }catch(e){failure(e)}
  finally{writing=false;void refresh()}
}
function drawDraftDue(){
  const name=draftDue?tr("截止 ","Due ")+clockLabel(draftDue):tr("截止","Deadline");
  el("entryDue").innerHTML=icon("calendar")+`<span>${esc(name)}</span>`;
  el("entryDue").title=draftDue?tr("新任务原截止：","New task deadline: ")+draftDue:tr("可选截止，不是插件计划日期","Optional native deadline, not the plan day");
  el("entryDue").setAttribute("aria-label",el("entryDue").title);
  el("entryDueClear").hidden=!draftDue;
}
async function pickDraftDue(){
  if(writing)return;
  const chosen=await nt.ui.pickDate();
  if(validDay(chosen)){draftDue=chosen;drawDraftDue()}
}
async function add(begin=false){
  const source=scope,title=input("title").value.trim(), due=draftDue;
  if(!title||source===undefined||writing||!board)return;
  writing=true;
  try{
    const fresh=new Board(await nt.data());
    if(fresh.locked(source)){show(tr("无法在这里新建事项","Cannot create a task here"));return}
    if(fresh.shared(source)&&!await nt.ui.confirm(tr("这是共享文件夹，确定在此添加事项？","Add this task to a shared folder?")))return;
    const id=nt.id();
    try{await nt.apply([{op:"task.create",id,title,...(source?{folder_id:source}:{}),...(due?{due:{date:due}}:{})}])}
    catch(err){if(!(await nt.data()).tasks.some(t=>t.id===id))throw err}
    if(input("title").value.trim()===title){input("title").value="";if(draftDue===due){draftDue=undefined;drawDraftDue()}}
    if(begin){
      writing=false;
      await refresh();
      if(board?.tasks.has(id))await focusClock.begin(id);
      else show(tr("已添加，请从事项菜单开始专注","Added. Start from the task menu."));
      return;
    }
    input("title").focus();
  }catch(e){failure(e)}
  finally{writing=false;void refresh()}
}
function editor(t:Item,resize=false,key?:string,newStage=false,point?:NativePoint){
  if(!board||dialog.open||chooser.open)return;
  const reason=board.reason(t);
  if(reason){show(reason);return}
  editing=t;
  resetGaps2911();
  editingPoint=point;
  addingStage=newStage||!!point;
  const selected=addingStage?undefined:key?entryByKey(plans,t.id,key):clockEntries(t.id)[0]??preferred(plans,t.id,day);
  if(key&&!selected){editing=undefined;stale();return}
  el("subject").textContent=t.title;
  el("openOriginal").textContent=openLabel();
  originalInfo(t);
  fillEditor(selected);
  if(point){
    const proposed=slotAt(point.day,minutes(point.from),30);
    input("day").value=point.day;input("at").value=point.from;
    input("end").value=proposed.to==="24:00"?"00:00":proposed.to;updateEditor();
  }
  dialog.showModal();
  if(narrow.matches)el("subject").focus();else input(resize?"end":"at").focus();
}
function fillEditor(entry?:Entry){
  if(!editing)return;
  editingEntry=entry;
  copying=false;
  const base=entry?.value, slot=slotOf(base);
  input("day").value=planDay(base)??day;
  input("at").value=slot?.from??(base||editing.start&&!editing.start_time?"":"09:00");
  input("end").value=slot?(slot.to==="24:00"?"00:00":slot.to):input("at").value?"09:30":"";
  if(narrow.matches&&!base&&!nativeDates(editing)&&input("day").value===today()){
    const soon=quickQuarter();
    // If the next 30-minute span doesn't fit today, don't move the user's date by default.
    input("at").value=soon.day===today()?soon.from:"";
    input("end").value=soon.day===today()?soon.to:"";
  }
  updateEditor();
}
function editorValue():Plan|undefined {
  const date=input("day").value,a=input("at").value,end=input("end").value;
  if(!validDay(date))return;
  const value=!a?date:end?{day:date,from:a,to:end==="00:00"?"24:00":end}:slotAt(date,minutes(a),30);
  return validPlan(value)?value:undefined;
}
function originalInfo(t:Item){
  el("originalInfo").textContent=[t.start?tr("原开始 ","Native start ")+t.start+" "+(t.start_time??""):"",
    t.due?tr("原截止 ","Native deadline ")+t.due.date+" "+(t.due.time??""):tr("原事项无截止","No native deadline")].filter(Boolean).join(" · ");
}
function quickQuarter(){
  const n=new Date(), next=(Math.floor((60*n.getHours()+n.getMinutes())/15)+1)*15;
  return next+30>=1440?slotAt(plus(dateOf(n),1),540,30):slotAt(dateOf(n),next,30);
}
function drawQuick(enabled:boolean){
  const group=el("quickArrange");
  group.hidden=!enabled;
  if(!enabled)return;
  const q=quickQuarter(), todayText=tr("今天","Today"), tomorrowText=tr("明天","Tomorrow");
  el("quickNext").textContent=(q.day===today()?todayText:tomorrowText)+" "+q.from;
  el("quickNext").title=tr("填入 30 分钟，不检查空闲","Fill a 30-minute period; availability not checked");
  el("quickNext").setAttribute("aria-label",el("quickNext").textContent+tr("，30 分钟"," for 30 minutes"));
  el("quickTomorrow").textContent=tomorrowText;
  el("quickDate").textContent=tr("仅日期","Date only");
  el("quickDate").setAttribute("aria-pressed",String(!input("at").value));
}
function updateEditor(){
  const a=input("at").value,b=input("end").value;
  const gapAllowed=!!editing&&!copying&&!addingStage&&!pendingSlot(editingEntry?.value);
  el("findGap2911").hidden=!gapAllowed;
  if(!gapAllowed&&!el("gapPanel2911").hidden)resetGaps2911();
  drawQuick(narrow.matches&&!copying&&!pendingSlot(editingEntry?.value));
  el("quickDate").hidden=addingStage;
  input("end").disabled=!a||copying;
  btn("clear").hidden=!a||copying||addingStage||narrow.matches;
  btn("copySlot").hidden=copying||!slotOf(editingEntry?.value);
  btn("removeSlot").hidden=copying||!editingEntry;
  const native=btn("nativeWrite"), state=el("nativeState"), plan=editingEntry?.value;
  native.hidden=state.hidden=copying||plan===undefined;
  state.textContent="";
  native.textContent=tr("写入原生日历","Write to native calendar");
  native.disabled=true;
  if(!native.hidden&&editing&&plan!==undefined){
    const whole=slotOf(plan)?nativePreview(editing,plan,"span"):undefined;
    const due=nativePreview(editing,plan,"due");
    const doneWhole=whole&&!("reason" in whole)&&!whole.changed;
    const doneDue=!("reason" in due)&&!due.changed;
    const canWrite=!!(whole&&!("reason" in whole)&&whole.changed)||!("reason" in due)&&due.changed;
    const single=tr("只写当前这段。原事项只有一组开始／截止，移动或删除插件计划不会同步原事项。","Only this block can be written; the original task has one start/deadline pair. Later plan edits or removal do not sync.");
    if(pendingSlot(plan)){
      native.textContent=tr("核对原生日历","Check native calendar");
      native.disabled=false;
      state.textContent=reviewCaption(reviewOf(editing.id,editingEntry!.key,plan)!);
    }else if(!sameTime(editorValue(),plan))state.textContent=tr("请先保存这段计划，再写入原生日历。","Save your changed plan first.");
    else if(doneWhole||doneDue){
      if(canWrite)native.textContent=tr("补写开始时间","Add native start");
      native.disabled=!canWrite;
      state.textContent=(doneWhole?tr("已在原生日历（完整时段）。","Already on native calendar as this time range."):
        slotOf(plan)?tr("已在原生日历（截止已匹配）。","Already on native calendar with this deadline."):
        tr("已在原生日历（日期已匹配）。","Already on native calendar with this date."))+" "+single;
    }else if(canWrite){native.disabled=false;state.textContent=single}
    else state.textContent=("reason" in due?due.reason:whole&&"reason" in whole?whole.reason:single);
  }
  if(mode==="sync"&&!native.hidden&&editingEntry&&!pendingSlot(plan)&&slotOf(plan)){
    native.textContent=tr("联动日历","Link calendar");
    native.disabled=!sameTime(editorValue(),plan);
    state.textContent=native.disabled?tr("先保存计划修改，再联动。","Save edits first."):tr("将此段作为原事项的唯一起止时间，后续拖动双向联动。","Use this block as the native schedule.");
  }
  native.title=state.textContent??"";
  el("removeSlot").textContent=slotOf(editingEntry?.value)?tr("移除这段","Remove this block"):tr("移除计划日","Remove plan day");
  el("startLabel").textContent=copying?tr("复制到日期","Copy to date"):tr("计划日期","Plan date");
  el("atLabel").textContent=copying?tr("副本开始时间","New start time"):tr("计划开始（可留空）","From (optional)");
  el("endLabel").textContent=copying?tr("结束（保留时长）","End (same duration)"):tr("计划结束","To");
  el("clear").textContent=tr("只留日期","Date only");
  el("copySlot").textContent=tr("再排一段","Add another segment");

  const firstNative=!copying&&!addingStage&&!!editing&&!nativeDates(editing)&&
    (editingEntry?!!pastSlot(editingEntry.value)&&entries(rawPlans,editing.id).length===1:!entries(rawPlans,editing.id).length)&&modeReady&&mode==="native";
  el("save").textContent=copying||addingStage?tr("保存分段","Save segment"):firstNative?tr("安排到原生日历","Plan on native calendar"):tr("保存计划","Save plan");
  const linkable=mode==="sync"&&!!a&&!!editing&&!copying&&!addingStage&&entries(rawPlans,editing.id).length===(editingEntry?1:0)&&(!nativeSpan(editing)||!!editingEntry&&planMatchesNative(editing,editingEntry.value));
  if(linkable)el("save").textContent=tr("保存并联动","Save & link");
  const end=b==="00:00"?"24:00":b;
  const info=linkable?tr("联动后，结束时间就是原事项的截止时间。","End becomes the real deadline.") :copying||addingStage?tr("给同一事项加一段，不复制原事项，也不写入原生日历。","Add time to this task without copying it or adding a native calendar entry."):
    firstNative?(narrow.matches?(a?tr("结束是真实截止；开始前不进「接下来」。","End is a real deadline; hidden from Next until start."):tr("仅设置原事项的截止日期，不设置开始时间。","Sets the original deadline date only, without setting a start.")):tr("首次符合条件时直接写原生，结束即真实截止。","Eligible first plans write one native schedule, with a real deadline.")):
      tr("只保存在插件，不改原事项。","Only the plan changes.");
  el("warning").textContent=(editingPoint?tr("只排计划时段，不改原开始，也不设原事项截止。","Plan a time block without changing the native start or adding a deadline."):info)+(a&&end==="24:00"?tr(" 00:00 表示当天结束。"," 00:00 means end of day."):
    a&&!end&&!copying?tr(" 结束留空按 30 分钟，最晚到当天结束。"," Blank end: 30 min, up to midnight."):"");
}
async function sourceMenu(){
  if(!board||writing||nt.context.place==="view")return;
  const options=[{value:"root",label:tr("根目录及所有子文件夹","Root and all subfolders")},...board.data.folders.map(f=>({value:f.id,label:board!.path(f.id)})).sort((a,b)=>a.label.localeCompare(b.label))];
  const pick=await nt.ui.choose(options,{at:el("scope"),value:scope??"root"});
  if(!pick||writing)return;
  const next=pick==="root"?null:pick;
  if(scope===next)return;
  scope=next;listScroll.inbox=0;draw();el("list").scrollTop=0;
}
function jump(s:string){
  if(!validDay(s)||day===s&&calendar==="day")return;
  calendar="day";day=s;listScroll.plan=0;
  draw();if(left==="plan")el("list").scrollTop=0;
}



function marksOf(id:string):Mark[]|null{
  if(progressDay!==day)return null;
  return progress.has(id)?progress.get(id)!:[];
}
const stagesOf=(id:string)=>stages.get(id)??[];
const stageRatio=(items:Stage[],marks:Mark[]|null)=>marks===null?"—/"+items.length:doneCount(items,marks)+"/"+items.length;
function dayProgressButton(t:Item){
  const count=stagesOf(t.id).length;
  if(!count)return "";
  return '<button type="button" class="progressButton" data-progress-id="'+esc(t.id)+'" aria-haspopup="dialog">'+
    stageRatio(stagesOf(t.id),marksOf(t.id))+'</button>';
}
function stageControl(t:Item,key:string){
  const current=stagesOf(t.id).find(s=>s.aliases.includes(key));
  if(!current||board?.locked(t.folder_id))return "";
  return '<button type="button" class="stageCheck" data-check-stage="'+esc(current.key)+'" aria-pressed="false" disabled>○</button>';
}
function updateStageButton(button:HTMLElement,t:Item,item:Stage,marks:Mark[]|null){
  const done=marks!==null&&stageChecked(item,marks);
  (button as HTMLButtonElement).disabled=marks===null||!!board?.locked(t.folder_id);
  button.setAttribute("aria-pressed",String(done));
  button.setAttribute("aria-label",(done?tr("取消这段完成","Uncheck this segment"):tr("完成这段","Complete this segment"))+
    " · "+t.title+" · "+formatStageTime(item.slot));
  button.title=button.getAttribute("aria-label")!;
  if(button.classList.contains("stageCheck"))button.textContent=done?"✓":"○";
  else button.textContent=done?tr("已完成","Done"):tr("标完成","Mark done");
}
function requestProgress(force=false){
  const date=day;
  if(progressPending===date||!force&&(progressDay===date||progressFailed===date))return;
  progressPending=date;
  const token=++progressSerial;
  void readDayProgress(date).then(snapshot=>{
    if(progressSerial!==token||date!==day)return;
    progress=snapshot;progressDay=date;progressFailed=undefined;
    decorateProgress();
  }).catch(()=>{
    if(progressSerial!==token||date!==day)return;
    progressFailed=date;progressDay=undefined;
    decorateProgress();
  }).finally(()=>{if(progressSerial===token)progressPending=undefined});
}
function decorateProgress(){
  const b=board;
  if(!b)return;
  for(const node of el("list").querySelectorAll<HTMLElement>(".task [data-progress-id]")){
    const id=node.dataset.progressId!, t=b.tasks.get(id);if(!t)continue;
    node.textContent=stageRatio(stagesOf(id),marksOf(id));
    node.setAttribute("aria-label",tr("分段进度","Segment progress")+" "+node.textContent+" · "+t.title);
    node.title=tr("查看这一天的分段进度","View this day's segment progress");
  }
  for(const node of el("blocks").querySelectorAll<HTMLElement>("[data-check-stage]")){
    const id=node.closest<HTMLElement>("[data-id]")?.dataset.id;
    const t=id?b.tasks.get(id):undefined;
    const item=t&&stagesOf(t.id).find(x=>x.key===node.dataset.checkStage);
    if(t&&item)updateStageButton(node,t,item,marksOf(t.id));
  }

  // Records with no remaining timed slot stay on their historical day without
  // increasing the numerator or denominator for the still-scheduled segments.
  let history=document.getElementById("stageHistory");
  const items=progressDay===day?[...progress].flatMap(([id,marks])=>{
    const task=b.tasks.get(id);
    return !task||!marks||!scoped(b,task)||left==="inbox"&&scope&&!b.parents(task.folder_id).some(f=>f.id===scope)?[]:
      orphanMarks(stagesOf(id),marks).length?[task]:[];
  }):[];
  if(items.length){
    if(!history){
      history=document.createElement("section");history.id="stageHistory";el("list").append(history);
    }
    history.innerHTML='<h3>'+tr("保留的分段记录","Retained segment history")+'</h3>'+items.map(t=>
      '<button type="button" class="stageHistoryItem" data-id="'+esc(t.id)+'" data-progress-id="'+esc(t.id)+'" aria-haspopup="dialog">'+
      esc(t.title)+' · '+orphanMarks(stagesOf(t.id),marksOf(t.id)??[]).length+tr(" 段"," segments")+'</button>').join("");
  }else history?.remove();
  if(chooser.open&&stageChooser)renderStageChooser();
}
function openStageChooser(t:Item){
  if(chooser.open||dialog.open||writing||drag)return;
  choosing=t.id;stageChooser=t.id;
  renderStageChooser();
  chooser.showModal();
  el("chooserTitle").focus();
  void pendingCompletion(t.id).then(pending=>{
    if(stageChooser!==t.id||!chooser.open)return;
    if(pending)pendingFinish=t.id;else if(pendingFinish===t.id)pendingFinish=undefined;
    renderStageChooser();
  }).catch(()=>{});
}
function renderStageChooser(){
  if(!stageChooser||!board)return;
  const t=board.tasks.get(stageChooser);
  if(!t||!scoped(board,t))return;
  const marks=marksOf(t.id), items=stagesOf(t.id);
  const focused=document.activeElement as HTMLElement|null;
  const focusedMark=focused?.dataset.checkStage,focusedOld=focused?.dataset.removeMark;
  el("chooserTitle").textContent=t.title;
  el("chooserHint").textContent=day.slice(5).replace("-","/")+" · "+
    (marks===null?progressFailed===day?tr("读不到进度，请刷新","Progress unavailable; refresh"):tr("读取分段进度…","Loading progress…"):
      items.length?tr("已完成 ","Completed ")+stageRatio(items,marks)+tr(" 段"," segments"):
      tr("当天没有已排时段","No timed segments that day"));
  const enabled=!board.reason(t)&&scoped(board,t);
  const add=btn("stageChooserAdd");
  add.hidden=!enabled;add.textContent=tr("再排一段","Add a segment");
  const finish=btn("stageChooserFinish"),hint=el("stageChooserFinishInfo");
  const allHere=!!marks&&items.length>0&&doneCount(items,marks)===items.length;
  const policy=finishPolicy(board,t,day);
  finish.hidden=!allHere&&pendingFinish!==t.id;
  finish.disabled=writing;
  finish.textContent=pendingFinish===t.id?tr("核对原事项","Check original task"):
    policy?tr("打开原事项","Open original task"):
    t.due?.repeat?tr("完成本次重复","Complete this occurrence"):tr("完成原事项","Complete original task");
  hint.textContent=finishFeedback?.id===t.id?finishFeedback.result.text:
    allHere&&policy?policy.text:
    t.due?.repeat?tr("仅在今天可确认时完成本次重复。","Only a verified occurrence due today is completed."):
    tr("所有日期的已排段都完成后，才完成原事项。","The original is completed only after all scheduled segments are marked.");
  const box=el("slotChoices"),scroll=box.scrollTop;
  box.innerHTML=items.map(s=>'<div class="stageLine"><button type="button" class="stageTime" data-stage-show="'+esc(s.key)+'">'+
    '<strong>'+formatStageTime(s.slot)+'</strong><small>'+(s.native?tr("原生主段","Native main slot"):tr("插件时段","Plugin segment"))+
    '</small></button>'+focusAction(s)+'<button type="button" class="stageToggle" data-check-stage="'+esc(s.key)+'"></button></div>').join("")+
    (marks?orphanMarks(items,marks).map(m=>'<div class="stageLine"><span><strong>'+formatStageTime(m)+'</strong><small>'+
    tr("已勾 · 原时段已调整","Completed · slot has moved or was removed")+
    '</small></span><button type="button" class="stageToggle" data-remove-mark="'+esc(m.key)+'" '+
    (board?.locked(t.folder_id)?"disabled":"")+'>'+tr("撤销勾选","Uncheck")+'</button></div>').join(""):"");
  for(const node of box.querySelectorAll<HTMLElement>("[data-check-stage]")){
    const s=items.find(s=>s.key===node.dataset.checkStage);if(s)updateStageButton(node,t,s,marks);
  }
  box.scrollTop=scroll;
  const sel=focusedMark?'[data-check-stage="'+CSS.escape(focusedMark)+'"]':focusedOld?'[data-remove-mark="'+CSS.escape(focusedOld)+'"]':"";
  if(sel)box.querySelector<HTMLElement>(sel)?.focus({preventScroll:true});
}
async function changeStageMark(id:string,key:string,done:boolean,old=false){
  if(writing||drag||!board||progressDay!==day)return;
  const date=day, earlier=marksOf(id), prior=stagesOf(id).find(s=>s.key===key);
  if(earlier===null||!old&&!prior)return;
  const notify=(msg:string)=>{
    if(chooser.open&&stageChooser===id){el("chooserHint").textContent=msg}
    else show(msg);
  };
  const staleMsg=()=>notify(tr("分段或进度已变化，请刷新后再勾选。","The segment or progress changed. Refresh and try again."));
  writing=true;
  try{
    const live=new Board(await nt.data()),t=live.tasks.get(id);
    if(!t||!scoped(live,t)||live.locked(t.folder_id)||day!==date){staleMsg();return}
    const [snapshot,before]=await Promise.all([readPlans(live),readTaskProgress(date,id)]);
    if(before===null||!sameMarks(earlier,before)){staleMsg();return}
    const groups=stagesFor(t,date,snapshot),selected=groups.find(x=>x.key===key);
    let after:Mark[];
    if(old){
      if(groups.some(g=>g.aliases.includes(key))||!before.some(m=>m.key===key)){staleMsg();return}
      after=before.filter(m=>m.key!==key);
    }else{
      if(!selected||!prior||!sameTime(selected.slot,prior.slot)||
        selected.aliases.slice().sort().join("|")!==prior.aliases.slice().sort().join("|")){staleMsg();return}
      if(stageChecked(selected,before)===done)return;
      after=markStage(selected,before,done);
    }
    if(!sameMarks(await readTaskProgress(date,id),before)){staleMsg();return}
    await writeTaskProgress(date,id,after);
    if(!sameMarks(await readTaskProgress(date,id),after)){staleMsg();return}
    ++progressSerial;progressPending=undefined;
    progress.set(id,after);restore=undefined;
    if(finishFeedback?.id===id)finishFeedback=undefined;
    decorateProgress();
    // Never complete from rendering, reload, focus timers or imported 4/4 logs.
    // Only this explicit transition can automatically submit a completion.
    if(!old&&done&&selected&&groups.length&&doneCount(groups,after)===groups.length){
      const result=await finishSegmentTask(id,date,(b,item)=>scoped(b,item),"check",{date,stage:selected});
      displayFinish(id,result);
    }else if(!chooser.open)show(t.title+" · "+(old?tr("已撤销历史勾选","Removed the historical mark"):tr("已完成 ","Completed ")+stageRatio(groups,after)+tr(" 段"," segments")));
  }catch{
    notify(tr("未能确认勾选是否保存，请刷新核对，不会自动重试。","Could not verify the progress change. Refresh to check; no retry was made."));
  }finally{writing=false;if(chooser.open&&stageChooser)renderStageChooser();void refresh()}
}

function displayFinish(id:string,result:FinishResult){
  finishFeedback={id,result};
  if(result.kind==="review")pendingFinish=id;else if(pendingFinish===id)pendingFinish=undefined;
  if(result.kind==="done"){
    if(chooser.open)chooser.close();
    show(result.text);
  }else if(chooser.open&&stageChooser===id)renderStageChooser();
  else show(result.text);
}

function openChooser(t:Item){
  if(chooser.open||dialog.open||writing||drag||!board||board.reason(t))return;
  const all=clockEntries(t.id);
  if(all.length<2){editor(t,false,all[0]?.key);return}
  choosing=t.id;stageChooser=undefined;
  el("stageChooserAdd").hidden=true;
  el("stageChooserFinish").hidden=true;
  el("stageChooserFinishInfo").textContent="";
  el("chooserTitle").textContent=t.title;
  el("chooserHint").textContent=tr("选择要查看的时间块","Choose a time block to show");
  el("slotChoices").innerHTML=all.map(entry=>{
    const slot=slotOf(entry.value)!;
    const s=slot.day+" · "+slot.from+"–"+slot.to;
    return `<button class="slotChoice" data-slot-key="${esc(entry.key)}" ${label(tr("查看 ","Show ")+s)}>
      <span>${slot.day}${slot.day===day?`<small>${tr("当前日期","Viewing")}</small>`:slot.day===today()?`<small>${tr("今天","Today")}</small>`:""}</span>
      <strong>${slot.from}–${slot.to}</strong>
    </button>`;
  }).join("");
  chooser.showModal();
  // Nothing is preselected or submitted by opening the chooser, including via Enter.
  el("chooserTitle").focus();
}
el("chooserClose").onclick=()=>chooser.close();
chooser.onclose=()=>{if(!chooser.open){choosing=undefined;stageChooser=undefined}};
el("stageChooserAdd").onclick=()=>{
  const t=stageChooser&&board?.tasks.get(stageChooser);
  if(t&&!writing){chooser.close();editor(t,false,undefined,true)}
};
el("stageChooserFinish").onclick=async()=>{
  const t=stageChooser&&board?.tasks.get(stageChooser),date=day;
  if(!t||!board||writing||drag)return;
  if(pendingFinish!==t.id&&finishPolicy(board,t,date)){
    chooser.close();void nt.ui.open(t.id).catch(failure);return;
  }
  writing=true;btn("stageChooserFinish").disabled=true;
  try{displayFinish(t.id,await finishSegmentTask(t.id,date,(b,item)=>scoped(b,item),"button"))}
  finally{writing=false;if(chooser.open&&stageChooser)renderStageChooser();void refresh()}
};
el("slotChoices").onclick=e=>{
  const target=e.target as HTMLElement;
  if(stageChooser){
    const t=board?.tasks.get(stageChooser);
    const mark=target.closest<HTMLElement>("[data-check-stage],[data-remove-mark]");
    if(!t)return;
    if(mark){
      if(mark.dataset.removeMark)void changeStageMark(t.id,mark.dataset.removeMark,false,true);
      else if(mark.dataset.checkStage)void changeStageMark(t.id,mark.dataset.checkStage,mark.getAttribute("aria-pressed")!=="true");
      return;
    }
    const selected=target.closest<HTMLElement>("[data-focus-stage]")?.dataset.focusStage;
    if(selected){
      const stage=stagesOf(t.id).find(s=>s.key===selected);
      if(stage){chooser.close();focusClock.start(t.id,stage)}
      return;
    }
    const stage=target.closest<HTMLElement>("[data-stage-show]")?.dataset.stageShow;
    const s=stages.get(t.id)?.find(a=>a.key===stage);
    if(s){chooser.close();void locateBlock({id:t.id,key:s.visual,expected:s.slot,...(s.native&&s.visual===s.key?{native:true}:{})})}
    return;
  }
  const button=target.closest<HTMLElement>("[data-slot-key]");
  const key=button?.dataset.slotKey, id=choosing;
  if(!key||!id)return;
  chooser.close();
  void locateBlock({id,key});
};
el("viewSlot").onclick=()=>{if(copyOffer)void locateBlock(copyOffer,true)};
async function locateBlock(ref:BlockRef,fromCopy=false,keepVisible=false){
  if(writing||drag||dialog.open)return;
  const attempt=++locationRequest;
  try {
    const b=new Board(await nt.data()), snapshot=await readPlans(b);
    if(attempt!==locationRequest||writing||drag||dialog.open||chooser.open||fromCopy&&copyOffer!==ref)return;
    const task=b.tasks.get(ref.id), value=ref.native?
      (task&&ref.expected&&planMatchesNative(task,ref.expected)?ref.expected:undefined):
      entryByKey(snapshot,ref.id,ref.key)?.value;
    const target=planDay(value);
    if(!task||!target||!scoped(b,task)||ref.expected&&!sameTime(value,ref.expected)){
      show(tr("这段已不存在或不可见，未跳转。","This block is missing or no longer visible."),!!restore&&restore.key!==ref.key);
      return;
    }
    // Older async refreshes must not redraw over the exact target we just resolved.
    ++loadId;applySnapshot(b,snapshot);lastToday=today();
    if(narrow.matches)switchCompact("schedule");
    if(day!==target){day=target;listScroll.plan=0;if(left==="plan")el("list").scrollTop=0}
    locatedKey=ref.key;
    calendar="day";draw();
    const selector='[data-key="'+CSS.escape(ref.key)+'"]';
    const node=el("blocks").querySelector<HTMLElement>(selector)??el("chips").querySelector<HTMLElement>(selector);
    if(node?.classList.contains("block")){
      const scroll=el("scroll");
      const lead=Math.min(64,scroll.clientHeight/3);
      const blockBox=node.getBoundingClientRect(),scrollBox=scroll.getBoundingClientRect();
      if(!keepVisible||blockBox.top<scrollBox.top||blockBox.bottom>scrollBox.bottom)scroll.scrollTop+=blockBox.top-scrollBox.top-lead;
      if((!keepVisible||!narrow.matches)&&(!narrow.matches||!fromCopy||!ref.expected))node.querySelector("button")?.focus({preventScroll:true});
    }else if(node){
      const chips=el("chips");
      chips.scrollLeft+=node.getBoundingClientRect().left-chips.getBoundingClientRect().left-6;
    }
    if(highlightTimer)window.clearTimeout(highlightTimer);
    highlightTimer=window.setTimeout(()=>{
      if(locatedKey!==ref.key)return;
      locatedKey=undefined;
      (el("blocks").querySelector(selector)??el("chips").querySelector(selector))?.classList.remove("located");
    },3200);
  } catch(e){failure(e)}
}

function switchPane(tab:"inbox"|"plan"){
  if(drag||writing||left===tab)return;
  listScroll[left]=el("list").scrollTop;
  left=tab;
  if(!restore&&!recovery?.prior&&!recovery?.drag)el("notice").hidden=true;
  draw();
  el("list").scrollTop=listScroll[left];
}
function updatePlan(id:string,action:string,key?:string){
  const t=board?.tasks.get(id);
  if(writing||!t)return;
  const now=today(), target=action==="remove"?undefined:action==="roll"?now:day;
  if(!["assign","remove","roll"].includes(action))return;
  const existing=action==="remove"?dated(plans,id,day):action==="roll"&&key?entryByKey(plans,id,key):
    loose(plans,id)[0];
  const prev=planDay(existing?.value);
  if(target===prev)return;
  if(action==="roll"&&(!prev||prev>=now||day!==now))return;
  if(action==="remove"&&prev!==day)return;
  if(now!==lastToday){void refresh();return}
  const slot=slotOf(existing?.value);
  void savePlan(t,existing,slot&&target?{...slot,day:target}:target,
    action==="remove"?"remove":action==="roll"?"roll":"pick");
}

type Drag={id:number;t:Item;entry?:Entry;native?:Slot;fromPoint?:NativePoint;listSource:boolean;moveNative:boolean;unsupportedCopy:boolean;node:HTMLElement;top:boolean;resize:boolean;copy:boolean;canCopy:boolean;x:number;y:number;offset:number;active:boolean;at?:number|null;blocked?:string;point?:[number,number]};
let drag:Drag|undefined, scrolling=0, suppress=false;
type KeyboardMove={t:Item;entry:Entry;slot:Slot;node:HTMLElement;at:number};
let keyMove:KeyboardMove|undefined;
function hideFootprint(){el("dropPreview299").hidden=true;el("marker").hidden=true;el("marker").classList.remove("conflict")}
function footprint(start:number,end:number,native:boolean,conflict:boolean){
  const box=el("dropPreview299");
  box.hidden=end<=start;
  box.style.top=start*px+"px";
  box.style.height=Math.max(1,(end-start)*px)+"px";
  box.dataset.native=String(native);
  box.dataset.conflict=String(conflict);
}
function keyboardMessage(s:string){el("keysStatus299").textContent=s}
function keyedPreview(d:KeyboardMove){
  const from=d.at, to=from+duration(d.slot), marker=el("marker");
  const warning=conflictText(periods,d.entry.key,d.t.id,from,to);
  const text=time(from)+"–"+time(to)+(warning?" · "+warning:"");
  marker.style.top=from*px+"px";marker.textContent=tr("仅改计划 ","Plan only ")+text;
  marker.hidden=false;marker.classList.toggle("conflict",!!warning);
  footprint(from,to,false,!!warning);
  keyboardMessage(d.t.title+" · "+text+" · "+tr("回车保存，Esc 取消","Enter to save, Escape to cancel"));
  const scroll=el("scroll"), top=el("grid").offsetTop+from*px, bottom=el("grid").offsetTop+to*px;
  if(top<scroll.scrollTop+12)scroll.scrollTop=Math.max(0,top-12);
  else if(bottom>scroll.scrollTop+scroll.clientHeight&&top-scroll.scrollTop>scroll.clientHeight/2)
    scroll.scrollTop=Math.max(0,top-32);
}
function finishKeys(commit=false){
  const d=keyMove;if(!d)return;
  keyMove=undefined;hideFootprint();d.node.classList.remove("moving");
  if(commit&&d.at!==minutes(d.slot.from)){
    keyboardMessage("");repaint=false;
    void savePlan(d.t,d.entry,slotAt(d.slot.day,d.at,duration(d.slot)),"keyboard",undefined,undefined,true);
  }else{
    keyboardMessage(commit?tr("计划时间未变。","Plan time unchanged."):tr("已取消移动。","Move canceled."));
    if(repaint){repaint=false;void refresh()}
  }
}
function keyboardMove(e:KeyboardEvent){
  if(e.isComposing||e.keyCode===229||e.isTrusted===false)return false;
  if(keyMove){
    if(e.key==="Tab"){finishKeys();return false}
    const d=keyMove;
    if(e.key==="Escape"||e.key==="Enter"||e.key===" "){
      e.preventDefault();if(!e.repeat)finishKeys(e.key!=="Escape");return true;
    }
    if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return false;
    e.preventDefault();
    const at=d.at+(e.key==="ArrowDown"?15:-15);
    // Never shorten a block or fold it into another day.
    if(at<0||at+duration(d.slot)>1440){
      keyboardMessage(tr("已到当天边界，不能再移动。","Day boundary. This block cannot move farther."));
      return true;
    }
    d.at=at;keyedPreview(d);return true;
  }
  if(e.key!==" "||!e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.repeat||drag||writing||dialog.open||chooser.open||
    focusClock.open||calendar!=="day"||!board||!(e.target instanceof HTMLElement))return false;
  const action=e.target.closest("[data-keys-move]"), node=action?.closest<HTMLElement>(".block.soft");
  const t=node&&board.tasks.get(node.dataset.id??"");
  const entry=t&&node?.dataset.key?entryByKey(plans,t.id,node.dataset.key):undefined;
  const slot=slotOf(entry?.value);
  if(!t||!node||!entry||!slot||slot.day!==day||pendingSlot(entry.value)||board.reason(t)||!scoped(board,t))return false;
  e.preventDefault();node.classList.add("moving");
  keyMove={t,entry,slot,node,at:minutes(slot.from)};
  keyedPreview(keyMove);return true;
}
function locate(x:number,y:number){
  const d=drag;
  if(!d)return;
  d.point=[x,y];
  const grid=el("grid").getBoundingClientRect(), scroll=el("scroll").getBoundingClientRect(), chip=el("allday").getBoundingClientRect();
  const within=x>=scroll.left&&x<=scroll.right;
  const all=!d.native&&!d.resize&&!d.copy&&within&&y>=chip.top&&y<=chip.bottom;
  const nativeGesture=!!d.native&&!d.copy, sizingNative=nativeGesture&&d.resize;
  d.blocked=undefined;
  const valid=within&&y>=scroll.top&&y<=scroll.bottom;
  const marker=el("marker");
  if(valid){
    const slot=d.native??slotOf(d.entry?.value);
    let start=d.fromPoint?minutes(d.fromPoint.from):d.resize&&slot?minutes(slot.from):0;
    const raw=(y-grid.top-d.offset)/px;
    const original=d.native?minutes(sizingNative&&!d.top?d.native.to:d.native.from):undefined;
    const sameAxis=original!==undefined&&Math.abs(raw-original)<7.5;
    const nearest=sameAxis?original:Math.round(raw/15)*15;
    const at=d.top&&slot?Math.max(0,Math.min(nearest,15*Math.floor((minutes(slot.to)-1)/15))):sizingNative&&sameAxis?nearest:d.resize?Math.min(1440,Math.max(15*(Math.floor(start/15)+1),nearest)):Math.min(1425,Math.max(0,nearest));
    d.at=at;
    marker.style.top=at*px+"px";
    if(d.top)start=at;
    const sum=at+duration(slot), until=d.top&&slot?minutes(slot.to):d.resize?at:Math.min(1440,sum);
    const now=new Date(), wall=now.getHours()*60+now.getMinutes();
    if(d.fromPoint&&y<grid.top+start*px){
      d.blocked=tr("请向下拉出计划时段。","Drag downward to set the block duration.");
    }else if(d.copy&&d.unsupportedCopy){
      d.blocked=tr("请从右侧已有时间块按 Ctrl 拖动分段；原事项未动。","Ctrl-drag an existing block from the timeline to add a segment. The original task was not moved.");
    }else if(nativeGesture&&!d.moveNative){
      d.blocked=tr("仅插件计划模式不移动原生时段。","Plugin-only mode doesn't move native time blocks.");
    }else if(nativeGesture&&((sizingNative?until:sum)>=1440||day<dateOf(now)||day===dateOf(now)&&(sizingNative&&!d.top?until:at)<=wall)){
      d.blocked=tr("原生仅支持未来时段，结束不能跨午夜。","Native schedules must be future and end before midnight.");
    }else if(d.copy&&sum>1440)d.blocked=tr("剩余时间放不下完整分段","Not enough time before midnight");
    if(d.blocked)d.at=undefined;
    const warning=conflictText(periods,d.copy?undefined:d.node.dataset.key,d.t.id,d.resize?start:at,until);
    marker.classList.toggle("conflict",!!warning||!!d.blocked);
    const tentativeNative=modeReady&&mode!=="plugin"&&!d.resize&&!d.copy&&until<1440&&
      (day>dateOf(now)||day===dateOf(now)&&at>wall)&&!nativeDates(d.t)&&!board?.shared(d.t.folder_id)&&
      (d.entry?!!pastSlot(d.entry.value)&&entries(rawPlans,d.t.id).length===1:!entries(rawPlans,d.t.id).length);
    const intent=mode==="sync"&&!nativeGesture&&!d.copy?tr("排程 · ","Schedule · "):nativeGesture?tr("移动原事项 ","Move native task "):d.copy?tr("给同一事项加一段 ","Add a segment to the same task "):tr("计划 ","Plan ");
    const preview=d.top?tr("开始 ","Start ")+time(start)+"–"+time(until)+tr(" · 结束不变"," · End unchanged"):sizingNative?tr("真实截止 ","Actual deadline ")+d.native!.to+" → "+time(until)+
      (time(until)===d.native!.to?tr(" · 未变"," · Unchanged"):tr(" · 松手保存，Esc 取消"," · Release to save, Esc to cancel")):
      intent+time(d.resize?start:at)+"–"+time(until)+
      (nativeGesture||tentativeNative?tr(" · 结束是真实截止"," · End is a real deadline"):d.fromPoint?tr(" · 只排计划"," · Plan only"):"");
    marker.textContent=d.blocked??preview+(warning?" · "+warning:"");
    if(d.blocked)el("dropPreview299").hidden=true;
    else footprint(d.resize?start:at,until,nativeGesture||tentativeNative,!!warning);
    if(!scrolling)scrolling=requestAnimationFrame(scrollDrag);
  }else{
    d.at=all?null:undefined;
    if(nativeGesture&&within&&y>=chip.top&&y<=chip.bottom)d.blocked=tr("原生时段不能在这里改为全天；可点开原事项调整。","This native time range can't be dropped into all-day. Open the original task to edit.");
  }
  marker.hidden=!valid;
  if(!valid)hideFootprint();
  el("allday").classList.toggle("hot",all);
  el("ghost").hidden=d.resize;
  el("ghost").textContent=(d.copy?tr("分段 · ","Segment · "):"")+d.t.title;
  el("ghost").style.transform=`translate(${Math.max(4,Math.min(innerWidth-228,x+15))}px,${Math.min(innerHeight-40,y+16)}px)`;
}
function scrollDrag(){
  scrolling=0;
  if(!drag?.active||!drag.point)return;
  const [x,y]=drag.point, outer=el("scroll"), box=outer.getBoundingClientRect();
  const delta=y-box.top<34?-7:box.bottom-y<34?7:0;
  if(!delta||y<box.top||y>box.bottom||x<box.left||x>box.right)return;
  const before=outer.scrollTop;outer.scrollTop+=delta;
  if(before!==outer.scrollTop)locate(x,y);
}
function release(commit=false){
  const d=drag;
  drag=undefined;
  if(!d)return;
  if(d.node.hasPointerCapture(d.id))d.node.releasePointerCapture(d.id);
  if(scrolling)cancelAnimationFrame(scrolling);
  scrolling=0;
  hideFootprint();el("ghost").hidden=true;
  el("allday").classList.remove("hot");
  d.node.classList.remove("moving");
  document.body.classList.remove("dragging");
  if(d.active){
    suppress=true;
    setTimeout(()=>{suppress=false},0);
    if(commit&&d.at!==undefined){
      const slot=slotOf(d.entry?.value);
      if(d.top&&d.at!==null){
        if(d.native)void saveNativeDrag({item:d.t,slot:d.native},{...d.native,from:time(d.at)});
        else if(slot)void savePlan(d.t,d.entry,{...slot,from:time(d.at)});
      }else if(d.native&&d.resize&&d.at!==null){
        void saveNativeDrag({item:d.t,slot:d.native},{...d.native,to:time(d.at)},"resize");
      }else if(d.fromPoint&&d.at!==null){
        void savePlan(d.t,undefined,{...d.fromPoint,to:time(d.at)},"start-point",undefined,d.fromPoint,true);
      }else if(d.resize){if(d.at!==null&&slot)void savePlan(d.t,d.entry,{...slot,to:time(d.at)})}
      else if(d.native&&d.at!==null){
        const target=slotAt(day,d.at,duration(d.native));
        if(d.copy)void savePlan(d.t,undefined,target,"stage-native",d.native);
        else if(d.moveNative)void saveNativeDrag({item:d.t,slot:d.native},target);
      }else void savePlan(d.t,d.entry,d.at===null?day:slotAt(day,d.at,duration(d.entry?.value)),d.copy?"copy":"clock",undefined,undefined,d.listSource);
    }else if(commit&&d.blocked)show(d.blocked,!!restore);

  }
  if(repaint){repaint=false;void refresh()}
}
let highlighted:HTMLElement[]=[];
function linkTask(target:EventTarget|null){
  if(drag?.active)return;
  const id=target instanceof Element?target.closest<HTMLElement>("[data-id]")?.dataset.id:null;
  if(id&&highlighted[0]?.isConnected&&highlighted[0].dataset.id===id)return;
  for(const n of highlighted)n.classList.remove("linked");
  highlighted=id?Array.from(document.querySelectorAll<HTMLElement>('[data-id="'+CSS.escape(id)+'"]')):[];
  if(highlighted.length>1)for(const n of highlighted)n.classList.add("linked");
}
document.addEventListener("pointerover",e=>linkTask(e.target));
document.addEventListener("pointerout",e=>{if(!e.relatedTarget)linkTask(null)});
document.addEventListener("focusin",e=>linkTask(e.target));
document.addEventListener("focusout",e=>linkTask(e.relatedTarget));
document.addEventListener("pointerdown",e=>{
  if(keyMove)finishKeys();
  if(!e.isPrimary||e.button!==0||writing||!board||drag||calendar!=="day")return;
  const target=e.target as HTMLElement,node=target.closest<HTMLElement>("[data-id]");
  if(!node||target.closest(".when,.deadline,.chip[data-open],[data-plan],[data-multi],[data-progress-id],[data-check-stage]"))return;
  if(e.pointerType==="touch"&&narrow.matches&&node.closest("#inbox"))return; // scroll the task list normally
  const t=board.tasks.get(node.dataset.id!);
  if(!t||board.reason(t))return;
  const modifier=e.ctrlKey||e.metaKey;
  const fromPoint=target.closest("[data-point-plan]")?schedulablePoint(board,t,day):undefined;
  const listSource=node.matches(".task");
  // A physical mouse can move native blocks even when a desktop side panel narrows the grid.
  const moveNative=node.hasAttribute("data-native-motion")&&(e.pointerType!=="touch"||!!target.closest("[data-top202],[data-native-resize]"));
  const native=(moveNative||modifier&&node.matches(".block.native")&&scoped(board,t)&&!narrow.matches)?nativeSpan(t):undefined;
  if(!native&&!fromPoint&&node.matches(".native,.block.locked"))return;
  const top=!!target.closest("[data-top202]");
  const resize=top||!!fromPoint||!!target.closest("[data-resize]")||!!(native&&moveNative&&target.closest("[data-native-resize]"));
  // A native deadline handle is inset; keep that grab offset rather than jumping on release.
  const offset=top?e.clientY-(el("grid").getBoundingClientRect().top+parseFloat(node.style.top)):resize&&native?e.clientY-(el("grid").getBoundingClientRect().top+minutes(native.to)*px):
    !resize&&node.classList.contains("block")?e.clientY-node.getBoundingClientRect().top:0;
  const entry=native||fromPoint?undefined:node.dataset.key?entryByKey(plans,t.id,node.dataset.key):preferred(plans,t.id,day);
  const softBlock=!resize&&node.classList.contains("soft")&&node.classList.contains("block")&&!!slotOf(entry?.value);
  const unsupportedCopy=!resize&&(!native&&!softBlock||!!pendingSlot(entry?.value));
  const canCopy=!resize&&(!!native||softBlock&&!unsupportedCopy);
  drag={id:e.pointerId,t,entry,native,fromPoint,listSource,moveNative,unsupportedCopy,node,top,x:e.clientX,y:e.clientY,resize,canCopy,copy:(canCopy||unsupportedCopy)&&modifier,offset,active:false};
});
document.addEventListener("pointermove",e=>{
  const d=drag;
  if(!d||d.id!==e.pointerId)return;
  if(!d.active&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
  e.preventDefault();
  d.copy=(d.canCopy||d.unsupportedCopy)&&(e.ctrlKey||e.metaKey);
  if(!d.active){
    d.active=true;d.node.setPointerCapture(e.pointerId);
    d.node.classList.add("moving");document.body.classList.add("dragging");
    el("ghost").textContent=d.t.title;
    if(!restore&&!recovery?.prior&&!recovery?.drag)el("notice").hidden=true;
  }
  locate(e.clientX,e.clientY);
});
document.addEventListener("pointerup",e=>{
  if(drag?.id!==e.pointerId)return;
  drag.copy=(drag.canCopy||drag.unsupportedCopy)&&(e.ctrlKey||e.metaKey);
  if(drag.active)locate(e.clientX,e.clientY);
  release(true);
});
document.addEventListener("pointercancel",()=>release());
window.addEventListener("blur",()=>{release();finishKeys()});
function modifier(e:KeyboardEvent){
  if((e.key!=="Control"&&e.key!=="Meta")||!drag||(!drag.canCopy&&!drag.unsupportedCopy)||!drag.active||!drag.point)return;
  drag.copy=e.ctrlKey||e.metaKey;
  locate(...drag.point);
}
document.addEventListener("keyup",modifier);
document.addEventListener("keydown",e=>{
  if(keyboardMove(e))return;
  modifier(e);
  if(e.key!=="Escape"||focusClock.open)return;
  if(drag){release();return}
  const band=el("dueBand") as HTMLDetailsElement;
  if(band.open&&!dialog.open&&!chooser.open){band.open=false;band.querySelector("summary")?.focus()}
});
document.addEventListener("click",e=>{
  if(suppress){e.preventDefault();e.stopImmediatePropagation();return}
  const target=e.target as HTMLElement, node=target.closest<HTMLElement>("[data-id]");
  if(target.closest("[data-browse]")){switchPane("inbox");return}
  if(!node||!board)return;
  const t=board.tasks.get(node.dataset.id!);if(!t)return;
  const progressButton=target.closest<HTMLElement>("[data-progress-id]");
  if(progressButton){openStageChooser(t);return}
  const checkButton=target.closest<HTMLElement>("[data-check-stage]");
  if(checkButton?.dataset.checkStage){void changeStageMark(t.id,checkButton.dataset.checkStage,checkButton.getAttribute("aria-pressed")!=="true");return}
  const action=target.closest<HTMLElement>("[data-plan]")?.dataset.plan;
  if(action){void updatePlan(t.id,action,target.closest<HTMLElement>("[data-plan]")?.dataset.key);return}
  if(target.closest("[data-point-plan]")){
    const point=schedulablePoint(board,t,day);
    if(point&&!writing)editor(t,true,undefined,false,point);
  }else if(target.closest("[data-open]"))void nt.ui.open(t.id).catch(failure);
  else if(target.closest("[data-edit],[data-resize]")){
    if(target.closest(".when")&&!node.dataset.key&&clockEntries(t.id).length>1)openChooser(t);
    else editor(t,!!target.closest("[data-resize]"),node.dataset.key);
  }
},true);

function drawMode(){
  const ready=modeReady&&!modeUpdating;
  for(const [id,kind,label] of [
    ["preferSync","sync",tr("双向同步","Sync")],["preferNative","native",tr("默认写原生","Native by default")],["preferPlugin","plugin",tr("仅插件计划","Plugin only")]
  ] as const){
    const button=btn(id);button.textContent=label;button.disabled=!ready;button.setAttribute("aria-pressed",String(mode===kind));
  }
  const info=el("modeInfo"), normal=!ready?(modeLoadFailed?tr("无法读取设置，只存插件","Settings unavailable; plugin only"):tr("读取排程设置中","Loading schedule mode")):
    mode==="sync"?tr("拖上边改开始，下边改截止。已有计划点开后选「联动日历」。","Drag either edge. Link existing plans in the editor."):
    mode==="native"?tr("自动写入时：结束＝真实截止；开始前不进「接下来」。","If written natively: end is a real deadline; hidden from Next until start."):
    tr("不改原事项，可在单段编辑里手动写入。","No original task changes. Manual write remains available.");
  const status=ready&&mode!=="plugin"&&calendar==="day"&&latestNativeResize?.day===day?latestNativeResize.text:normal;
  if(info.textContent!==status)info.textContent=status;
  el("caption").textContent=mode!=="plugin"?
    tr("原生日程：拖正文移动；上边改开始，下边改真实截止，松手保存，Esc 取消。","Native schedule: drag the body to move or the bottom to change the actual deadline. Release to save, Escape to cancel."):
    tr("点击原生块打开事项 · Ctrl 拖动给同一事项加一段","Click native blocks to open the task · Ctrl-drag to add a segment");
  el("modeInfo").title=mode==="native"?
    tr("合格的首次安排或过去暂存单段可写原生；桌面拖原生块会移动真实开始和截止，Ctrl 加段只存插件。全天只设截止。","Eligible first placements or a lone past-only fallback can write natively. Moving a native block changes its real start/deadline; Ctrl-drag saves a plugin segment. Date-only sets a deadline."):
    normal;
}
function showNativeResizeSaved(target:Slot,note:string){
  latestNativeResize={day:target.day,text:note+" · "+target.from+"–"+target.to+" · "+tr("改动记录可撤销","Undo in Change history")};
  if(nativeResizeStatusTimer)window.clearTimeout(nativeResizeStatusTimer);
  nativeResizeStatusTimer=window.setTimeout(()=>{latestNativeResize=undefined;drawMode()},7500);
  drawMode();
}
async function setMode(next:PlaceMode){
  if(modeUpdating||writing||drag||mode===next||!modeReady)return;
  modeUpdating=true;drawMode();
  try{await nt.storage.set(modeKey,next);mode=next}
  catch(e){failure(e)}
  finally{modeUpdating=false;drawMode();if(board)draw()}
}
async function saveNativeDrag(source:DragSource,target:Slot,action:"move"|"resize"="move"){
  if(writing||drag||action==="resize"&&sameTime(source.slot,target))return;
  writing=true;
  try{
    if(!await allowSlot(target,action==="move"||action==="resize"?"native:"+source.item.id:undefined))return;
    const result=await commitNativeDrag(source,target,(b,t)=>scoped(b,t),action);
    if(result.kind==="review"&&result.ticket){
      restore=undefined;
      show(result.note,false,undefined,{id:result.ticket.source,target:result.ticket.slot,drag:result.ticket});
    }else if(result.kind==="written"){
      restore=undefined;
      if(action==="resize"||mode==="sync"){
        // Keep unrelated notices/recovery visible, but don’t leave a stale undo action.
        el("undo").hidden=true;
        showNativeResizeSaved(target,result.note);
      }else show(result.note+" · "+target.from+"–"+target.to+" · "+tr("撤销请用设置 → 改动记录","Undo from Settings → Change history"));
    }else show(result.note,!!restore);
  }catch(e){failure(e)}finally{writing=false;void refresh()}
}
async function reviewNativeDrag(intent:Recovery,ticket:Ticket){
  if(writing||drag)return;
  writing=true;
  try{
    const result=await reviewDrag(ticket);
    show(result==="written"?tr("已核对原生日程。撤销请用设置 → 改动记录。","Native schedule verified. Undo from Settings → Change history."):
      result==="absent"?ticket.action==="copy"?tr("没读到这次副本；没有再创建，请核对原生日历。","This specific copy was not found. No new copy was made. Check the native calendar."):
        tr("找不到原事项，没有重试写入。","The original task is unavailable. No write was retried."):
      result==="different"?tr("原事项的时间或提醒与这次请求不同；没有重复写入。","The native time or reminders differ from the attempt. Nothing was written again."):
      tr("待核对记录已变化，请刷新。","The pending record changed; refresh."));
  }catch{
    show(dragReviewText(ticket),false,undefined,intent);
  }finally{writing=false;void refresh()}
}
async function reviewStored(intent:Recovery&{prior:Entry}){
  if(writing||drag)return;
  writing=true;
  try{
    const {key,value}=intent.prior;
    const [data,actual]=await Promise.all([nt.data(),nt.storage.get(key)]);
    const live=new Board(data),item=live.tasks.get(intent.id);
    if(!item||!scoped(live,item)){show(tr("事项不可用，插件记录仍保留。","Task unavailable; the plugin record was kept."));return}
    const written=planMatchesNative(item,intent.target);
    if(!matches(actual,value)){
      if(written&&matches(actual,undefined))show(tr("已在原生日历，旧插件记录已清理。","Already on the native calendar; retained plugin record cleared."));
      else stale();
      return;
    }
    if(!matches(await nt.storage.get(key),value)){stale();return}
    // Recovery never applies task changes. Keep the old slot if native differs,
    // and disarm automatic attempts; only remove an exact confirmed shadow.
    const retained=written?undefined:bare(value);
    await persist(key,retained);
    if(!matches(await nt.storage.get(key),retained)){stale();return}
    if(dialog.open)dialog.close();
    restore=undefined;
    show(written?
      tr("已在原生日历，旧插件记录已清理。撤销原生请用设置 → 改动记录。","On the native calendar; retained plugin record cleared. Undo native changes using Settings → Change history."):
      tr("原事项没有匹配这次写入的时间。原时段仍在插件，不会自动重试。","The original does not have the attempted time. The original slot remains in the plugin; no automatic retry."));
  }catch{
    show(tr("仍无法核对或清理；原计划记录保留，请稍后再核对。","Still unable to check or clear the record. The retained plan is not retried automatically."),false,undefined,intent);
  }finally{writing=false;void refresh()}
}
async function recoverNative(){
  const intent=recovery;
  if(!intent||writing||drag)return;
  if(intent.drag){await reviewNativeDrag(intent,intent.drag);return}
  if(intent.prior){await reviewStored({...intent,prior:intent.prior});return}
  try {
    const b=new Board(await nt.data()), t=b.tasks.get(intent.id);
    if(recovery!==intent||writing||drag)return;
    if(!t||b.reason(t)||!scoped(b,t)){show(tr("事项已不可用，未写入。","Task is unavailable; nothing written."));return}
    if(planMatchesNative(t,intent.target)){
      show(tr("已在原生日历，无需重复保存。","Already on the native calendar; no duplicate was saved."));
      if(dialog.open)dialog.close();void refresh();
      return;
    }
    await savePlan(t,undefined,intent.target,"recover");
  }catch{show(tr("仍无法读取原事项，请稍后再核对。","Still unable to read the original task. Please try again."),false,undefined,intent)}
}
el("preferSync").onclick=()=>void setMode("sync");
el("preferNative").onclick=()=>void setMode("native");
el("preferPlugin").onclick=()=>void setMode("plugin");
el("recoverNative").onclick=()=>void recoverNative();

el("compactTasks").onclick=()=>{if(!writing&&!drag)switchCompact("tasks")};
el("compactSchedule").onclick=()=>{if(!writing&&!drag)switchCompact("schedule")};
el("planTab").onclick=()=>switchPane("plan");
el("inboxTab").onclick=()=>switchPane("inbox");
el("refresh").onclick=()=>void refresh();
el("scope").onclick=()=>void sourceMenu().catch(failure);
function shiftCalendar(delta:number){
  if(drag||writing)return;
  if(calendar==="month"){month=monthStep(month,delta);draw()}else jump(plus(day,delta));
}
el("date").onclick=()=>void nt.ui.pickDate().then(d=>{
  if(!validDay(d))return;
  if(calendar==="month"){month=monthOf(d);draw()}else jump(d);
}).catch(failure);
el("today").onclick=()=>{
  if(calendar==="month"){month=monthOf(today());draw()}
  else if(narrow.matches&&day===today()){
    timelineScroll.delete(day);restoreTimeline();
  }else jump(today());
};
el("prev").onclick=()=>shiftCalendar(-1);
el("next").onclick=()=>shiftCalendar(1);
el("monthMode").onclick=()=>{
  if(calendar!=="month"&&!drag){calendar="month";month=monthOf(day);draw()}
};
el("dayMode").onclick=()=>jump(day);
el("month").onclick=e=>{
  const cell=(e.target as Element).closest<HTMLElement>("[data-day]");
  if(cell?.dataset.day){jump(cell.dataset.day);el("date").focus()}
};
el("entryDue").onclick=()=>void pickDraftDue().catch(failure);
el("entryDueClear").onclick=()=>{if(!writing){draftDue=undefined;drawDraftDue();el("entryDue").focus()}};
input("title").addEventListener("compositionstart",()=>{composing=true});
input("title").addEventListener("compositionend",()=>{composing=false});
input("title").onkeydown=e=>{
  if(e.key==="Enter"&&!e.isComposing&&!composing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)void add()}
};
el("start24").onclick=()=>{if(!composing)void add(true)};
el("add").onclick=()=>{if(!composing)void add()};
el("dismiss").onclick=()=>{if(recovery?.prior)dismissedReviews.add(recovery.prior.key);el("notice").hidden=true;copyOffer=undefined};
el("undo").onclick=()=>void undo();
el("close").onclick=()=>dialog.close();
function setEditorEnd(){
  const at=input("at").value;
  const sum=at?minutes(at)+duration(editingEntry?.value):0;
  const end=at&&(!copying||sum<=1440)?time(Math.min(sum,1440)):"";
  input("end").value=end==="24:00"?"00:00":end;
  updateEditor();
}
input("at").oninput=setEditorEnd;
input("end").oninput=updateEditor;
input("day").oninput=updateEditor;
el("quickNext").onclick=()=>{
  const q=quickQuarter();
  input("day").value=q.day;input("at").value=q.from;input("end").value=q.to;
  updateEditor();
};
el("quickTomorrow").onclick=()=>{
  input("day").value=plus(today(),1);
  updateEditor();
};
el("quickDate").onclick=()=>{
  input("at").value=input("end").value="";
  updateEditor();
};
narrow.addEventListener("change",()=>{
  finishKeys();
  if(dialog.open)updateEditor();
  if(narrow.matches){
    const focus=document.activeElement;
    if(focus&&el("schedule").contains(focus))switchCompact("schedule");
    else if(focus&&el("inbox").contains(focus))switchCompact("tasks");
    restoreTimeline();
  }
});
let gapSequence2911=0,gaps2911:Slot[]=[],gapTimer2911:number|undefined;
const gapPanel2911=el("gapPanel2911"),gapNumber2911=input("gapMinutes2911");
function resetGaps2911(){
 clearTimeout(gapTimer2911);++gapSequence2911;gaps2911=[];gapPanel2911.hidden=true;
 el("findGap2911").setAttribute("aria-expanded","false");
 el("gapChoices2911").replaceChildren();el("gapStatus2911").textContent="";
}
async function showGaps2911(afterStale=false){
 clearTimeout(gapTimer2911);
 const n=++gapSequence2911, d=input("day").value, length=gapNumber2911.valueAsNumber, id=editing?.id;
 const choices=el("gapChoices2911"), status=el("gapStatus2911");
 gaps2911=[];choices.replaceChildren();
 if(!id||!dialog.open||gapPanel2911.hidden)return;
 if(!validDay(d)||!validGapMinutes(length)){
   status.textContent=tr("请选择日期和有效分钟数。","Choose a date and a valid number of minutes.");return;
 }
 if(d<today()){status.textContent=tr("这一天已过去，请换个日期。","This day has passed. Choose another.");return}
 status.textContent=tr("正在查看空档…","Checking free time…");
 const stable=()=>n===gapSequence2911&&dialog.open&&!gapPanel2911.hidden&&editing?.id===id&&input("day").value===d&&gapNumber2911.valueAsNumber===length;
 try{
   const b=new Board(await nt.data()), task=b.tasks.get(id);
   if(!task||b.reason(task)||!scoped(b,task))throw Error("Task unavailable");
   const next=await freeTimes(b,d,length);
   if(!stable())return;
   gaps2911=next;
   status.textContent=next.length?afterStale?tr("刚才的空档已变化，下面是重新核对后的选项。","That time changed; these are the checked options."):
     tr("点击一个空档即可安排。","Choose a time to schedule it."):
     tr("当天没有足够长的空档，试试缩短时长或换天。","No long enough gap on this day. Try less time or another day.");
   for(const g of next){
     const button=document.createElement("button");
     button.type="button";button.textContent=g.from+"–"+g.to;
     button.title=tr("新增插件计划：","Add plugin time block: ")+button.textContent;
     button.onclick=()=>{
       const t=editing;if(!t||writing||drag||!stable()||!gaps2911.includes(g))return;
       void savePlan(t,undefined,g,"free-gap",undefined,undefined,true);
     };
     choices.append(button);
   }
   if(next.length&&narrow.matches)requestAnimationFrame(()=>{if(stable())choices.scrollIntoView({block:"center"})});
 }catch{
   if(stable())status.textContent=tr("无法完整核对日程，暂不建议空档。","Schedule incomplete; no suggested times.");
 }
}
el("findGap2911").onclick=()=>{
 if(!editing||writing||el("findGap2911").hidden)return;
 if(!gapPanel2911.hidden){resetGaps2911();return}
 gapPanel2911.hidden=false;
 el("findGap2911").setAttribute("aria-expanded","true");
 gapNumber2911.value=String(duration(editorValue()));
 void showGaps2911();
};
function scheduleGaps2911(){
 if(gapPanel2911.hidden)return;
 clearTimeout(gapTimer2911);++gapSequence2911;gaps2911=[];el("gapChoices2911").replaceChildren();
 gapTimer2911=window.setTimeout(()=>void showGaps2911(),160);
}
gapNumber2911.oninput=scheduleGaps2911;
input("day").addEventListener("input",scheduleGaps2911);
function commitEditor(dateOnly=false){

  const s=input("day").value,a=dateOnly?"":input("at").value,e=input("end").value;
  if(!editing||!s||!input("day").checkValidity()||(!dateOnly&&(!input("at").checkValidity()||!input("end").checkValidity()))){
    problem(tr("请填入有效日期和时间。","Enter a valid date and time."));return;
  }
  if(addingStage&&!a){problem(tr("请为新增分段选择开始时间。","Choose a start time for this segment."));return}
  if(copying&&(!a||!e)){
    problem(tr("请选择开始时间，并预留足够时长（不跨午夜）。","Choose a start that fits before midnight."));return;
  }
  const target=!a?s:!e?slotAt(s,minutes(a),30):{day:s,from:a,to:e==="00:00"?"24:00":e};
  if(!validPlan(target)){
    problem(tr("结束要晚于开始，00:00 表示当天结束。","End must follow start. Use 00:00 for midnight."));return;
  }
  void savePlan(editing,editingEntry,target,editingPoint?"start-point":copying?"copy":addingStage?"stage":"clock",undefined,editingPoint);
}
el("save").onclick=()=>commitEditor();
el("clear").onclick=()=>commitEditor(true);
el("copySlot").onclick=()=>{
  if(!editing)return;
  const slot=slotOf(editingEntry?.value);
  if(!slot)return;
  copying=true;
  // Blank is intentional: require a distinct user-chosen start before copying.
  input("at").value="";input("end").value="";updateEditor();input("at").focus();
};
el("removeSlot").onclick=()=>{
  if(editing&&editingEntry&&!copying)void savePlan(editing,editingEntry,undefined);
};

async function writeNative(){
  const task=editing, entry=editingEntry;
  if(!task||!entry||writing||copying||!dialog.open)return;
  const pending=reviewOf(task.id,entry.key,entry.value);
  if(pending?.prior){await reviewStored({...pending,prior:pending.prior});return}
  if(!sameTime(editorValue(),entry.value))return;
  writing=true;
  const stillOpen=()=>dialog.open&&editing?.id===task.id&&editingEntry?.key===entry.key&&
    !copying&&sameTime(editorValue(),entry.value);
  const snapshot=async()=>{
    const [data,value]=await Promise.all([nt.data(),nt.storage.get(entry.key)]);
    const live=new Board(data), now=live.tasks.get(task.id);
    if(!now||live.reason(now)||!scoped(live,now)||!matches(value,entry.value))return;
    return now;
  };
  const changed=()=>problem(tr("事项、权限或计划已变化，未写入。请关闭后重试。","Task, permissions or plan changed. Nothing written. Reopen and retry."));
  try {
    const first=await snapshot();
    if(!first||!stillOpen()){changed();return}
    let mode:NativeMode="due";
    if(slotOf(entry.value)){
      const span=nativePreview(first,entry.value,"span"), due=nativePreview(first,entry.value,"due");
      const allowsSpan=!("reason" in span)&&span.changed;
      const allowsDue=!("reason" in due)&&due.changed;
      if(allowsSpan&&allowsDue){
        const selection=await nt.ui.choose([{value:"span",label:spanChoice()},{value:"due",label:dueChoice()}],{at:el("nativeWrite")});
        if(selection!=="span"&&selection!=="due")return;
        mode=selection;
      }else if(allowsSpan)mode="span";
    }
    const preview=nativePreview(first,entry.value,mode);
    if(!stillOpen())return;
    if("reason" in preview){problem(preview.reason);return}
    if(!preview.changed){
      originalInfo(first);
      problem(tr("原事项已有匹配日期与时间，未重复写入。","The original already has matching dates and times. No duplicate write."));
      return;
    }
    if(!await nt.ui.confirm(nativeConfirmText(first,preview))||!stillOpen())return;
    // Recheck after confirmation: only the fields actually shown may be written.
    const live=await snapshot();
    if(!live||!stillOpen()){changed();return}
    const check=nativePreview(live,entry.value,mode);
    if("reason" in check){problem(check.reason);return}
    if(!check.changed||JSON.stringify(check.op)!==JSON.stringify(preview.op)){changed();return}
    await nt.apply([check.op]);
    const after=(await nt.data()).tasks.find(t=>t.id===task.id);
    if(!after||!nativeReadBack(after,check.desired)){
      problem(tr("已提交，但回读的时间不匹配。请打开原事项核对，不要重复写入。","Submitted, but the read-back times differ. Check the original task before retrying."));
      return;
    }
    if(stillOpen()){editing=after;originalInfo(after);updateEditor()}
    problem(tr("已写入并核对原事项：","Written and verified on the original task: ")+nativeCaption(check.desired)+
      tr("。插件计划未改。","; plugin plans unchanged."));
  }catch(e){
    const code=(e as NtError)?.code;
    problem(code==="forbidden"?tr("没有权限写入此事项。","Cannot write this task."):
      tr("未能核实写入结果，请打开原事项核对。不会自动重试。","Could not verify the write. Check the original task; it will not be retried."));
  }finally{writing=false;void refresh()}
}
el("nativeWrite").onclick=()=>{
  if(mode==="sync"&&editing&&editingEntry&&!pendingSlot(editingEntry.value)&&slotOf(editingEntry.value)){
    void savePlan(editing,editingEntry,editingEntry.value,"clock",undefined,undefined,false,true);return;
  }
  void writeNative();
};

el("openOriginal").onclick=()=>{
  if(!editing)return;
  const id=editing.id;dialog.close();
  void nt.ui.open(id).catch(failure);
};
dialog.onclose=()=>{if(dialog.open)return;editing=undefined;editingEntry=undefined;copying=false;addingStage=false;editingPoint=undefined;resetGaps2911()};
nt.on("data",()=>void refresh());
window.addEventListener("focus28-plan-change",()=>void refresh());
nt.on("context",()=>{release();finishKeys();init();if(nt.context.place==="view")scope=nt.context.folder??null;void refresh()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh();else{release();finishKeys()}});
const focusClock=installFocus(()=>({
  tasks:board?.data.tasks??[],open:board?[...board.tasks.values()].filter(t=>scoped(board!,t)):[],
  stages:stagesOf,day
}),id=>board?.tasks.get(id)?.title);
el("weekMode2").onclick=weekView(()=>day,{
 schedule:t=>{jump(today());editor(t,false,undefined,true)},
 jump:s=>{jump(s);if(narrow.matches)switchCompact("schedule")},
 begin:(id,n)=>void focusClock.begin(id,n),scope:(b,t)=>scoped(b,t),
 save:async(t,row,d,slot)=>{
   if(row.key==="native:"+t.id){await saveNativeDrag({item:t,slot:{day:d,from:time(row.a),to:time(row.b)}},slot);return}
   const e=entryByKey(plans,t.id,row.key);
   if(!e||!sameTime(slotOf(e.value),{day:d,from:time(row.a),to:time(row.b)})){stale();return}
   await savePlan(t,e,slot,"clock");
 }
});
init();setInterval(()=>{if(lastToday!==today()&&!dialog.open&&!chooser.open)void refresh();else updateNow()},30000);void refresh();