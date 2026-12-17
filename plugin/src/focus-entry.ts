import {installStudio,countToday} from "./studio";
import {wakeSound,ring} from "./flow24";
import {following,restMins,hasNext} from "./focus";
import {alarms} from "./alarm";
import type {EndTicket} from "./alarm-ticket";
import {focused,spanKey,segmentButton,inspectTimeline,stamp25} from "./timeline25";
import {axisModes,axisWindow,inAxis,groupedRounds297,type AxisMode} from "./journal-297";
import {askSwitch297} from "./focus-switch-ui297";
import {switchFocus297,switchMessage297} from "./focus-switch297";
import "./focus-entry.css";
import {garden,gardenTone,ink} from "./garden";
import "./focus26.css";
import "./rhythm.css";
import {renderRhythm} from "./rhythm";
import "./journal-desk.css";
import "./journal27.css";
import "./focus-dial292.css";
import {installFocusRail} from "./focus-rail";
import {installCaptureSearch} from "./focus-note-finder";
import {readRoundOutcomes} from "./focus-outcomes";
import {installReviewBadge} from "./focus-review-badge";
import {installRoundResult} from "./focus-result-ui";
import {installResearchNotes,installResearchHistory} from "./focus-research-ui";
import {applyExclusions,readExclusions,type ExclusionRow} from "./focus-exclusion";
import {installExclusion} from "./focus-exclusion-ui";
import {DAY,FOCUS,ClockChanged,FocusConflict,checkedHistory,readHead,submit,view,bjDay,midnight,ArchiveConflict,ArchiveClosedForExtension,createFocusClock,canExtend,focusOwnerKey,folderFocusKey,folderIdFromKey,type Round,type Action,type Start} from "./focus";
import {focusFolderChoices,focusFolderPath,focusOwnerLabel,focusOwnerNames,startOwner} from "./focus-folders";
import {activeSpans,type Interval} from "./ledger";
import {readManual,type ManualBook} from "./focus-backfill";
import {installManual} from "./manual-editor";
import {journalControls} from "./journal-controls";
import {matchFilter,intervalSource} from "./focus-export";
import {focusInsights} from "./focus-insights";
import {stepMonth,monthWindow} from "./focus-calendar";
import {Board,minutes} from "./data";
import {readComparisonPlans} from "./plans";
import {installTimerOptions} from "./focus-options";
import {readCorrections,projectCorrections,type CorrectionBook} from "./focus-correction";
import {currentBlocks,equalOffer,rereadBlocks,type Offered} from "./focus-next-block";
import {correctionOnDay,correctionSheet,followupSheet,offeredLabel,pickBlock} from "./focus-next-ui";
import {savedPlan} from "./plan-snapshot";
import type {Block} from "./analysis24";
import type {Plans} from "./meta";
import type {Target} from "./focus";
import "./focus28.css";
import {pinsUi,tailSheet} from "./focus-tools-ui29";
import {effectiveMs,suggestBreak,type Pin} from "./focus-tools29";
import {natural,canReopen29} from "./focus-extra";

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T;
const button=(id:string)=>$<HTMLButtonElement>(id);
const dateInput=$<HTMLInputElement>("date");
const tr=(zh:string,en:string)=>nt.context.language==="en"?en:zh;
const esc=(v:string)=>v.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const update=(id:string,v:string)=>{const node=$(id);if(node.textContent!==v)node.textContent=v};
const html=(id:string,v:string)=>{if(fragment.get(id)!==v){$(id).innerHTML=v;fragment.set(id,v)}};
const fragment=new Map<string,string>();
const assign=(id:string,test:boolean)=>{const b=button(id);if(b.disabled!==test)b.disabled=test};
const free="free";
const fromMenu=nt.context.place==="menu";
const clock=createFocusClock();
const narrow=matchMedia("(max-width:760px)");
/* Set the landing pane once per mounted mobile journal, not on ticks or host sync.
   The task-menu entry and mouse-first narrow desktop windows keep their behavior. */
const phoneJournal293=nt.context.place==="page"&&nt.context.id==="focus-log"&&!nt.context.task&&
  narrow.matches&&nt.context.layout==="narrow"&&matchMedia("(hover:none) and (pointer:coarse)").matches;
const icon='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="8.5"/><path d="M10 2h4m-2 3V2m8 3-2 2m-6 7 3-4"/></svg>';
$("icon").innerHTML=icon;
document.body.classList.toggle("menu",fromMenu);
let day=bjDay(Date.now()),latestDay=day,include="",title=new Map<string,string>(),choices=new Map<string,string>(),folderChoices=new Map<string,string>(),ownerNames=new Map<string,string>();
let head:Round|undefined, archives:Round[]=[], ready=false, loading=true, ledgerReady=false, busy=false, statsIndex=0, syncIndex=0;
let unavailable=0,sealAttempt="",manualBook:ManualBook|undefined;
let locatedFocus="",allEntries27=false;const firstRows27=3;let dayResults=new Map<string,{text:string}>();let manualPartial=false,excludePartial=0,rawArchives:Round[]=[],excludedRows:ExclusionRow[]=[];
let modeView:"day"|"month"="day", month=day.slice(0,7);
let picked=fromMenu&&nt.context.task?nt.context.task:free, mobileOpen=phoneJournal293, toneKey="";

let refreshHandle:number|undefined;
const pins29=pinsUi($("pins29"),button("pinAdd29"),tr,()=>({ready:ready&&!fromMenu&&!busy,active:!!head&&view(head,clock().at).mode!=="finished",task:picked,limit:timerOptions.value(),choices}),preset=>void act("start",undefined,undefined,preset));
let correctionBook:CorrectionBook|undefined;let excludedIds28=new Set<string>();
let adaptive29=false;
let currentPlan:{b:Board;p:Plans}|undefined, offers:Offered[]=[];
let historical=false, planCheck=0, historicalPlan:Block[]|undefined, historyPlanStatus:"loading"|"missing"|"failed"|"saved"="missing";
async function readHistorical(){
  const n=++planCheck, d=day;historicalPlan=undefined;historyPlanStatus="loading";paint();
  try{
    const result=await savedPlan(d);if(n!==planCheck||day!==d)return;
    historicalPlan=result;historyPlanStatus=result?"saved":"missing";
  }catch{if(n!==planCheck||day!==d)return;historyPlanStatus="failed"}
  paint();
}
button("historicalToggle28").onclick=()=>{
  historical=!historical;
  if(historical)void readHistorical();
  else{planCheck++;paint()}
};
window.addEventListener("plan-snapshot28",()=>{if(historical)void readHistorical()});
button("currentBlock28").onclick=()=>pickBlock(offers,tr,target=>{
  if(timerOptions.value()===undefined){alertUser(tr("先设置有效计时长度，再开始这段。","Set a valid timer duration first."));reveal(true);return}
  if(head&&!head.closed)void requestSwitch297(target);else void act("start",undefined,target);
});
function openLater28(round:Round){
  if(!round.closed||!choices.has(round.taskId)||busy)return;
  followupSheet(round,name(round.taskId),tr,()=>{
    alertUser(tr("已给同一事项新增一段，仅在插件排程中。","Added a block to the same task in the plugin planner."),true);
    void read();
  });
}
button("later28").onclick=()=>{if(head)openLater28(head)};
function openCorrection28(id:string,open:boolean){
  if(!id||busy||excludedIds28.has(id))return false;
  const row=correctionBook?.rows.get(id);if(!row||row.unavailable)return false;
  if(!open)return true;
  correctionSheet(row,roundName(row.raw),tr,()=>{
    alertUser(tr("计入时间已更新，原记录仍在。","Counted time updated; the original is intact."),true);
    void read();
  });
  return true;
}
$("correctionRows28").onclick=e=>{
  const id=(e.target as Element).closest<HTMLButtonElement>("button[data-correct28]")?.dataset.correct28;
  if(id)openCorrection28(id,true);
};
const name=(id:string)=>focusOwnerLabel({taskId:id,folderId:folderIdFromKey(id)},ownerNames,tr);
const roundName=(r:{taskId:string;folderId?:string})=>focusOwnerLabel(r,ownerNames,tr);
const pad=(n:number)=>String(n).padStart(2,"0");
function duration(ms:number,seconds=false){
  const minutes=Math.floor(ms/60000),h=Math.floor(minutes/60),s=Math.floor(ms/1000)%60;
  if(!minutes&&!s&&ms) return tr("不足 1 秒","<1s");
  return (h?h+tr(" 小时 ","h "):"")+(minutes%60||!h?(minutes%60)+tr(" 分钟"," min"):"")+
    (s&&(seconds||!minutes)?" "+s+tr(" 秒","s"):"");
}
const insights=focusInsights(tr,duration);
const logs=journalControls(tr,duration,()=>paint());
const manual=installManual(tr,()=>({day,titles:title,book:manualBook,ready:ready&&ledgerReady&&!!manualBook}),()=>read(),(v,ok)=>alertUser(v,ok));
const timerOptions=installTimerOptions($("logTimerOptions"),tr,()=>paint());
const researchHistory=installResearchHistory($<HTMLDetailsElement>("researchHistory"),tr,()=>({
  day,ready:ready&&ledgerReady,rounds:[...rawArchives,...(head?[head]:[])],titles:ownerNames
}));
const captureFinder=installCaptureSearch(tr,()=>{research.check();void badge.refresh(true)});
const badge=installReviewBadge($<HTMLButtonElement>("journalQueue"),tr,()=>{
  const mode=head?view(head,clock().at).mode:"idle";
  return {ready:ready&&!fromMenu,round:head,running:mode==="running"||mode==="paused"};
},()=>void captureFinder.open({pending:true}));
const outcome=installRoundResult($("logRoundResult"),tr,()=>({round:head,ready,visible:!!head&&title.has(head.taskId)}),
  ()=>{if(!fromMenu)void loadLedger()});
$("journalNoteFind").onclick=()=>void captureFinder.open({day});
const research=installResearchNotes($("logResearchNotes"),tr,()=>{
  const mode=head?view(head,clock().at).mode:"idle";
  const held=mode==="running"||mode==="paused"||mode==="rest";
  const who=held?head?.taskId:(!fromMenu&&picked==="free"&&head?.closed&&title.has(head.taskId))?head.taskId:picked;
  return {ready,round:head&&(head.taskId===free||title.has(head.taskId))?head:undefined,capture:mode==="running"||mode==="paused",task:who&&title.has(who)?who:undefined};
},()=>{if(!fromMenu)void researchHistory.refresh()},taskId=>void captureFinder.open({taskId}));
const exclusion=installExclusion($<HTMLDetailsElement>("archiveManage"),tr,()=>({
  day,rows:excludedRows,ready:ready&&ledgerReady,available:!excludePartial,
  activeFinished:!!head?.closed&&head.runs[0]<midnight(day)+DAY&&head.runs.at(-1)!>midnight(day),title:name
}),()=>read());
const rail=installFocusRail($("journalFocusRail"),tr,()=>{
  const now=clock(),v=head?view(head,now.at):undefined;
  const mode=v?.mode==="running"||v?.mode==="paused"?v.mode:"idle";
  const owner=head?(head.folderId?roundName(head):head.taskId===free?name(free):title.get(head.taskId)):undefined;
  const amount=v?(v.stopwatch?Math.floor(v.elapsed/1000)*1000:v.remaining):0;
  return {round:head,mode,digits:display(amount),owner:owner??tr("事项不可见","Unavailable task"),
    permitted:!!owner,show:ready&&narrow.matches&&!fromMenu&&!mobileOpen&&!document.body.classList.contains("zen"),enabled:ready&&!busy&&!now.backwards&&!v?.clockError};
},{toggle:m=>void act(m==="paused"?"continue":"pause"),details:()=>reveal(true),detailsLabel:phoneJournal293?()=>tr("专注","Focus"):undefined,recorded:()=>{research.check();void researchHistory.refresh()}});
const maxDate="2099-12-31",minDate="1900-01-01";
const display=(ms:number)=>{const a=Math.ceil(ms/1000);return pad(Math.floor(a/60))+":"+pad(a%60)};
const timestamp=(ms:number,start:number)=>ms>=start+DAY?"24:00":new Date(ms+8*3600_000).toISOString().slice(11,19).replace(/:00$/,"");
const alertUser=(v:string,ok=false)=>{$( "alert").hidden=!v;$("alert").dataset.kind=ok?"success":"error";update("alert",v)};
const studio=fromMenu?undefined:installStudio(pickPeriod,id=>{
 if(busy||!ready||!choices.has(id)||head&&view(head,clock().at).mode!=="finished")return false;
 picked=id;setTimeout(()=>{reveal(true);$("timer").scrollIntoView({block:"start"})},0);return true;
});
button("open21").onclick=()=>studio?.open(modeView==="month"?month+"-01":day,modeView==="month",head&&!head.closed?head.taskId:picked);
button("goalEdit21").onclick=()=>studio?.open(latestDay,false,picked);
function firstHistory(){
  const base=modeView==="month"?monthWindow(month).first:bjDay(midnight(day)-6*DAY);
  return base<latestDay?base:latestDay;
}
function rescope(){
  if(!ledgerReady||!include||firstHistory()<include){
    ledgerReady=false;loading=true;paint();void loadLedger();
  }else paint();
}
function pickPeriod(d:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<minDate||d>maxDate)return;
  const m=midnight(d);
  if(!Number.isFinite(m)||bjDay(m)!==d)return;
  const changed=day!==d;
  if(changed){locatedFocus="";allEntries27=false;$<HTMLDetailsElement>("planComparison").open=false}
  day=d;month=d.slice(0,7);modeView="day";if(changed&&historical)void readHistorical();rescope();void researchHistory.refresh();
}
function moveMonth(next:string){
  if(next.slice(0,4)<"1900"||next.slice(0,4)>"2099")return;
  month=next;modeView="month";rescope();
}
function setMode(v:"day"|"month"){
  if(v===modeView)return;
  if(v==="month")month=day.slice(0,7);
  modeView=v;rescope();
}
function records(){
  return projectCorrections([...archives,...(manualBook?.rounds??[]),...(ready&&head?[head]:[])],correctionBook);
}
function partial(){return !ready||unavailable>0||excludePartial>0||!!correctionBook?.partial||manualPartial||!!manualBook?.conflicts||!!manualBook?.unavailable}
function paintInsights(now:number){
  const isMonth=modeView==="month";
  if(!ledgerReady)studio?.dailyGoal(latestDay,-1,false);
  else if(isMonth||day!==latestDay)studio?.dailyGoal(latestDay,countToday(records(),now),partial());
  $("daily").hidden=isMonth;$("monthly").hidden=!isMonth;
  button("dayView").setAttribute("aria-pressed",String(!isMonth));
  button("monthView").setAttribute("aria-pressed",String(isMonth));
  if(!isMonth){manual.paint();exclusion.paint();paintLedger(now);return}
  update("monthTitle",tr(month.replace("-","年")+"月",month));
  assign("previousMonth",month==="1900-01");
  assign("nextMonth",month==="2099-12");
  const current=ledgerReady?records():undefined;
  const inMonth=insights.month(month,latestDay,now,current,ledgerReady&&!partial());
  renderRhythm($("rhythm"),inMonth,monthWindow(month).lead,tr,duration,id=>ready?name(id):tr("未核对","Unverified"),partial());
  const filter=logs.update(inMonth??[],ready?ownerNames:new Map(),month,partial());
  toolsLabel27(filter!=="all");
}
function toolsLabel27(filtered:boolean){
  const label=filtered?tr("筛选中 · 导出","Filtered · Export"):tr("筛选与导出","Filter & export");
  update("journalToolsFull27",label);update("journalToolsShort27",filtered?tr("已筛选","Filtered"):tr("更多","More"));
  $("journalToolsToggle").setAttribute("aria-label",label);
}
function identityColor(id:string){
  return "color"+ink(id);
}
const clockRange=(s:Interval,base:number)=>stamp25(s.a,base)+"–"+stamp25(s.b,base);
const intervalKey=spanKey;
let axisMode:AxisMode="all",axisDay="";
const openGroups297=new Set<string>();
$("axisZoom297").onclick=e=>{
  const k=(e.target as HTMLElement).closest<HTMLButtonElement>("button[data-zoom297]")?.dataset.zoom297 as AxisMode|undefined;
  if(k&&axisModes.includes(k)&&axisMode!==k){axisMode=k;paint();$("axisZoom297").querySelector<HTMLButtonElement>('[data-zoom297="'+k+'"]')?.focus({preventScroll:true})}
};
$("entries").addEventListener("toggle",e=>{
  const d=e.target;
  if(d instanceof HTMLDetailsElement&&d.dataset.round297&&$("entries").contains(d)){
    if(d.open)openGroups297.add(d.dataset.round297);else openGroups297.delete(d.dataset.round297);
  }
},true);
function paintAxis297(base:number){
  if(axisDay!==day){axisDay=day;axisMode="all";openGroups297.clear()}
  const w=axisWindow(base,axisMode);
  const labels=[tr("全天","All day"),tr("上午","Morning"),tr("下午","Afternoon"),tr("晚上","Evening")];
  html("axisZoom297",axisModes.map((m,i)=>{
    const x=axisWindow(base,m);
    return '<button type="button" data-zoom297="'+m+'" aria-pressed="'+(m===axisMode)+'" aria-controls="timeAxis">'+labels[i]+
      (m==="all"?"":'<small>'+stamp25(x.start,base).slice(0,2)+'–'+stamp25(x.end,base).slice(0,2)+'</small>')+'</button>';
  }).join(""));
  const hours=(w.end-w.start)/3600000;
  const root=$("timeAxis");
  if(root.dataset.hours!==String(hours)){
    root.dataset.hours=String(hours);
    root.style.setProperty("--hour",100/hours+"%");
  }
  html("ticks",Array.from({length:hours+1},(_,i)=>{
    const label=stamp25(w.start+i*3600000,base);
    const major=Number(label.slice(0,2))%3===0;
    return '<span class="mark201'+(major?' major201':'')+'" title="'+label+'" style="left:'+100*i/hours+'%"><b>'+label.slice(0,2)+'<em>:00</em></b></span>';
  }).join(""));
  $("axisZoom297").setAttribute("aria-label",tr("时间轴显示范围","Timeline range"));
  return w;
}
const slip=document.createElement("dialog");
slip.id="slip2";slip.innerHTML='<h2>专注分钟转习惯</h2><p></p><input readonly aria-label="专注码"><small>复制到习惯打卡 Plus 对应日期的分钟习惯 → 从专注日志导入。只计完整分钟，需手动确认。</small><button type="button">关闭</button>';
document.body.append(slip);slip.querySelector("button")!.onclick=()=>slip.close();
const note2=document.createElement("button");note2.type="button";note2.textContent="导出当天 Markdown";note2.id="obs2";
$("taskRows").after(note2);
const pad2=document.createElement("dialog");pad2.id="note2";pad2.innerHTML='<h2>科研日志 · Markdown</h2><p>包含当前可见标题及已记录的成果。仅本地预览，可复制到 Obsidian。</p><textarea readonly rows="11"></textarea><button type="button">全选</button><button type="button">关闭</button>';
document.body.append(pad2);
const area=pad2.querySelector("textarea")!;
pad2.querySelectorAll("button")[0].onclick=()=>area.select();
pad2.querySelectorAll("button")[1].onclick=()=>pad2.close();
note2.onclick=async()=>{
 if(!ready||!ledgerReady||busy){alertUser("请等待读取完成。");return}
 const d=day,raw=records(),s=activeSpans(raw,clock().at,d,1).stats[0];
 const visible=new Set((await nt.data()).tasks.map(t=>t.id));
 const clean=(v:string)=>v.replace(/[\\[\]<>!#*_\u0000-\u001f]/g," ");
 const lines=["# "+d+" 专注日志",partial()?"仅含已核对记录":"","计时 "+duration(s.ms)+" · "+s.full+" 轮","","## 时间与成果"];
 const seen=new Set<string>();
 for(const part of s.spans){
   const known=!part.conflict&&visible.has(part.taskId);
   lines.push("- "+clockRange(part,midnight(d))+"  "+(known?clean(name(part.taskId)):part.conflict?"归属待核对":"自由、项目或不可见事项"));
   const outcome=known&&dayResults.get(part.id);
   if(outcome&&!seen.has(part.id)){lines.push("  - 成果："+clean(outcome.text));seen.add(part.id)}
 }
 area.value=lines.join("\n");pad2.showModal()
};
$("taskRows").onclick=async e=>{
  const source=(e.target as Element).closest<HTMLButtonElement>("button[data-slip]");
  if(source){
    const id=source.dataset.slip!,d=day,n=Number(source.dataset.amount),caption=name(id);
    if(!title.has(id)||partial()||!n||!(await nt.data()).tasks.some(t=>t.id===id))return;
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(d+"|"+id));
    const token=[...new Uint8Array(digest)].slice(0,8).map(v=>v.toString(16).padStart(2,"0")).join("");
    slip.querySelector("p")!.textContent=d+" · "+caption+" · "+n+" 分钟";
    const input=slip.querySelector("input")!;input.value="F2-"+d.replaceAll("-","")+"-"+token+"-"+n;
    slip.showModal();input.select();return;
  }
  const id=(e.target as Element).closest<HTMLButtonElement>("button[data-pick-task]")?.dataset.pickTask;
  if(!id||busy||!ready||!choices.has(id)||(head&&view(head,clock().at).mode!=="finished"))return;
  // Selecting a past task never restarts its old round or assigns an old time slot.
  picked=id;reveal(true);
  $("timer").scrollIntoView({block:"start"});
  $("controls").querySelector<HTMLButtonElement>('[data-act="start"]')?.focus({preventScroll:true});
};
const timeline=inspectTimeline($("journalTimelineDetail"),$("timeAxis"),id=>{
  locatedFocus=id;paint();
  const getRow=()=>$("entries").querySelector<HTMLElement>('[data-focus-entry="'+CSS.escape(id)+'"]');
  if(getRow()?.closest<HTMLElement>("#entries > li")?.hidden){allEntries27=true;paint()}
  const d=getRow()?.closest<HTMLDetailsElement>("details[data-round297]");
  if(d?.dataset.round297){openGroups297.add(d.dataset.round297);d.open=true}
  const row=getRow();row?.scrollIntoView({block:"nearest"});row?.focus({preventScroll:true});
},(key,open)=>openCorrection28(key.split("|")[1],open));
function paintLedger(now:number){
  dateInput.max=maxDate;dateInput.min=minDate;
  if(dateInput.value!==day)dateInput.value=day;
  update("dateText",day.replaceAll("-","/"));
  assign("next",day>=maxDate);assign("previous",day<=minDate);
  const base=midnight(day),today=day===latestDay,axis=paintAxis297(base),timer=head&&view(head,now);
  const switching=timer?.mode==="running"||timer?.mode==="paused";
  if(today&&currentPlan&&ready&&!busy&&(!head||timer?.mode==="finished"||switching))
    offers=currentBlocks(currentPlan.b,currentPlan.p,now).filter(o=>!switching||o.target.taskId!==head?.taskId);
  else offers=[];
  $("currentBlock28").hidden=!offers.length;
  if(offers.length)update("currentBlock28",(switching?tr("切换专注 · ","Switch focus · "):"")+offeredLabel(offers,tr));
  $("goal21").hidden=!today;
  $("historicalPlan28").hidden=!historical;
  $("historicalToggle28").setAttribute("aria-expanded",String(historical));
  update("historicalToggle28",historical?tr("隐藏原计划","Hide original plan"):tr("显示原计划","Show original plan"));
  update("historicalLabel28",historyPlanStatus==="saved"?tr("原计划 · 已保存的当日快照","Original plan · saved snapshot"):
    historyPlanStatus==="loading"?tr("读取计划快照…","Reading plan snapshot…"):
    historyPlanStatus==="missing"?tr("这天没有已保存的快照；不以当前计划替代。","No saved snapshot. Current plans are not substituted."):
    tr("快照未能读取，请核对后重试。","Snapshot unavailable. Check again."));
  $("historicalTrack28").hidden=!historical||historyPlanStatus!=="saved";
  const correctionRows=ledgerReady?[...correctionBook?.rows.values()??[]].filter(r=>correctionOnDay(r.raw,day)&&
    (!r.unavailable||r.end!==undefined)&&!excludedIds28.has(r.raw.id)):[];
  const tails=ledgerReady?[...correctionBook?.tails.rows.values()??[]].filter(r=>r.end!==null&&correctionOnDay(r.raw,day)):[];
  html("tailRows29",tails.map(r=>'<button type="button" data-tail29="'+esc(r.raw.id)+'">'+esc(tr("撤销超时补记：","Undo extra focus: ")+roundName(r.raw))+'</button>').join(""));
  $("corrections28").hidden=!correctionRows.length&&!tails.length;
  update("correctionTitle28",tr("修正计时或撤销超时补记","Adjust end or undo extra focus"));
  html("correctionRows28",correctionRows.map(r=>'<button type="button" data-correct28="'+esc(r.raw.id)+'"'+(r.unavailable?' disabled':'')+'>'+
    esc(roundName(r.raw)+" · "+new Date(r.raw.runs.at(-1)!+8*3_600_000).toISOString().slice(11,19)+(r.end!==undefined?tr(" · 已修正"," · Corrected"):""))+'</button>').join(""));
  update("todayLabel",today?tr("今日专注","Today’s focus"):tr("当日专注","Focus that day"));
  if(!ledgerReady){
    update("total","—");update("overviewFoot",loading?tr("正在读取专注记录…","Reading journal…"):tr("记录未读完整，请重新打开页面核对","Journal unavailable. Reopen to check."));
    $("clock201").hidden=true;html("gardenLegend","");html("axisTrack","");html("historicalTrack28","");html("entries","");html("taskRows","");html("chart","");
    $("empty").hidden=true;$("focusIntegrity").hidden=true;$("moreEntries27").hidden=true;
    timeline.update(base,[],new Map());insights.day(undefined,day,false);logs.update([],ready?ownerNames:new Map(),day,true);return;
  }
  const projected=records();
  const {stats}=activeSpans(projected,now,day);
  if(today)studio?.dailyGoal(latestDay,stats[6].full,partial());
  const s=stats[6],availableNames=ready?ownerNames:new Map<string,string>();
  const filter=logs.update([s],availableNames,day,partial());
  toolsLabel27(filter!=="all");
  insights.day(s,day,!partial());
  update("total",duration(s.ms));
  const counts=s.spans.length+tr(" 段 · "," intervals · ")+s.full+tr(" 个核定番茄"," verified rounds")+(s.full!==s.rawFull?" / "+s.rawFull+tr(" 原始"," raw"):"");
  const warnings=[s.conflictMs?tr("归属待核对：","Attribution pending: ")+duration(s.conflictMs,true):"",
    s.overlapMs?tr("重叠时间只计一次","Overlapping time counted once"):"",
    s.duplicateConflictIds.length?tr("有同一轮的不同版本待核对。","Conflicting versions of a round need review."):"",
    unavailable?tr("有 "+unavailable+" 条历史无法读取，以下为已读记录。",unavailable+" archived records unavailable; showing confirmed records."):"",
    correctionBook?.partial?tr("有修正记录未核对，原时段暂保留。","Some adjustments are unverified; the original intervals remain visible."):"",
    excludePartial?tr("有排除状态尚未核对，未确认的时段仍计入。","Some exclusions are unverified; those intervals remain included."):"",manualPartial||manualBook?.unavailable?tr("有补记未能读取。","Some manual entries could not be read."):"",
    manualBook?.conflicts?tr("有 "+manualBook.conflicts+" 笔补记的版本冲突，暂未计入。",manualBook.conflicts+" manual entries have conflicting versions and were not counted."):"",
    !ready?tr("当前计时未能核对；仅显示已读取的归档。","Current round unavailable; showing readable archives only."):""].filter(Boolean);
  update("overviewFoot",counts);$("focusIntegrity").hidden=!warnings.length;update("focusIntegrity",warnings.join(" · "));
  const filtered=s.spans.filter(r=>matchFilter(r,filter,availableNames));
  const grouped=groupedRounds297(filtered,projected,base,now);
  const more=grouped.length-firstRows27,entryToggle=button("moreEntries27");entryToggle.hidden=more<=0;
  entryToggle.setAttribute("aria-expanded",String(allEntries27&&more>0));
  if(more>0)update("moreEntries27",allEntries27?tr("收起更多时段","Show fewer intervals"):
    tr("查看其余 "+more+" 条","Show "+more+" more entries"));
  $("empty").hidden=!!filtered.length;
  update("emptyCopy",filter!=="all"?tr("没有符合筛选条件的时段。","No intervals match this filter."):today?
    tr("今天还没有专注记录。可以开始一轮，也可以补记已经结束的时间。","No focus yet. Start a round or add a past interval."):
    tr("这一天没有专注记录。","No focus recorded on this day."));
  $("emptyAction").hidden=!today||filter!=="all";
  const minute=100*(now-axis.start)/(axis.end-axis.start);
  const current=$("clock201");
  current.hidden=!(today&&minute>=0&&minute<100);
  if(!current.hidden){
    const clockLabel=stamp25(now,base).slice(0,5);
    update("clock201",clockLabel);
    current.style.left="clamp(24px,"+minute+"%,100% - 24px)";
    current.setAttribute("aria-label",tr("当前时间 ","Now ")+clockLabel);
  }
  const visibleRanges=filtered.filter(r=>inAxis(r,axis)),ranges=visibleRanges.map(focused);
  const owners=Array.from(new Set(visibleRanges.filter(r=>!r.conflict).map(r=>focusOwnerKey(r))));
  html("gardenLegend",owners.slice(0,5).map(id=>'<span><i class="'+identityColor(id)+'"></i>'+esc(name(id))+'</span>').join("")+(owners.length>5?'<small>+'+(owners.length-5)+'</small>':""));
  const bars=visibleRanges.map((r,i)=>segmentButton(ranges[i],base,availableNames,"range "+(r.conflict?"unassigned":identityColor(focusOwnerKey(r))),axis)).join("")+
    (today&&minute>=0&&minute<100?'<div class="now" aria-hidden="true" style="left:'+minute+'%"></div>':"");
  const activeRange=$("timeAxis").contains(document.activeElement)?(document.activeElement as HTMLElement)?.dataset.span25:undefined;
  html("axisTrack",bars);
  $("timeAxis").setAttribute("aria-label",tr("实际专注 · ","Actual focus · ")+stamp25(axis.start,base)+"–"+stamp25(axis.end,base));
  const snapshot=historical?(historicalPlan??[]).filter(x=>inAxis(x,axis)).map((x,i)=>({...x,key:"snapshot:"+i+":"+x.a+":"+x.b,lane:"snapshot" as const})):[];
  html("historicalTrack28",snapshot.map(x=>segmentButton(x,base,availableNames,"planRange28",axis)).join(""));
  timeline.update(base,[...ranges,...snapshot],availableNames,axis);
  if(activeRange&&document.activeElement===document.body)$("timeAxis").querySelector<HTMLButtonElement>('[data-span25="'+CSS.escape(activeRange)+'"]')?.focus({preventScroll:true});
  const seenOutcome=new Set<string>();const listFocus=($("entries").contains(document.activeElement)?(document.activeElement as HTMLElement)?.dataset.focusEntry:"")||"";
  const summaryFocus=($("entries").contains(document.activeElement)?(document.activeElement as HTMLElement)?.dataset.summary297:"")||"";
  const intervalHtml=(r:Interval,hidden=false)=>{
    const label=r.conflict?tr("重叠 · 不分配给任何事项","Overlap · not attributed to any task"):r.running?tr("进行中","In progress"):r.cutBefore||r.cutAfter?tr("跨日 · 当天部分","Portion of cross-day session"):
      r.source==="manual"||r.source==="extra"?intervalSource(r,tr):
      r.part&&s.spans.some(before=>before.id===r.id&&before.b<=r.a)?tr("暂停后继续","After a pause"):"";
    const shownName=r.conflict?tr("待核对时段","Unassigned interval"):roundName(r);
    const outcomeText=!r.conflict&&r.id&&!r.folderId&&availableNames.has(r.taskId)&&!seenOutcome.has(r.id)?dayResults.get(r.id)?.text:undefined;
    if(outcomeText)seenOutcome.add(r.id);
    const time=r.running&&!r.conflict?timestamp(r.a,base)+tr(" 起"," onward"):clockRange(r,base);
    return '<li tabindex="-1" data-focus-entry="'+esc(intervalKey(r))+'"'+(locatedFocus===intervalKey(r)?' class="locatedFocus"':"")+(hidden?' hidden':"")+'><div class="entryTime"><i class="'+(r.conflict?"unassigned":identityColor(focusOwnerKey(r)))+'"></i><time>'+time+'</time></div><div class="entryTitle"><span title="'+esc(shownName)+'">'+esc(shownName)+'</span>'+
      (label?'<small>'+label+'</small>':"")+'</div><strong>'+duration(r.b-r.a,true)+'</strong>'+(outcomeText?'<span class="outcomeInline">'+esc(tr("本轮结果：","Result: ")+outcomeText)+'</span>':"")+'</li>';
  };
  html("entries",grouped.map(({parts,group},index)=>{
    const hide=index>=firstRows27&&!allEntries27;
    if(!group)return intervalHtml(parts[0],hide);
    const first=parts[0],end=parts.at(-1)!;
    const live=group.running?tr(" · 进行中"," · Running"):group.paused?tr(" · 已暂停"," · Paused"):"";
    return '<li class="roundGroup297"'+(hide?' hidden':"")+'><details data-round297="'+esc(group.id)+'"'+(openGroups297.has(group.id)?" open":"")+'>'+
      '<summary data-summary297="'+esc(group.id)+'"><strong>'+esc(roundName(first))+'</strong><small>'+esc(stamp25(first.a,base)+"–"+stamp25(end.b,base)+live)+'</small> · '+
      esc(tr("有效 ","Focused ")+duration(group.focus,true)+tr(" · 暂停 "," · Paused ")+duration(group.pause,true))+
      '<small>'+esc(parts.length+tr(" 段"," intervals"))+'</small></summary><ul>'+parts.map(p=>intervalHtml(p)).join("")+'</ul></details></li>';
  }).join(""));
  if(summaryFocus&&document.activeElement===document.body)$("entries").querySelector<HTMLElement>('[data-summary297="'+CSS.escape(summaryFocus)+'"]')?.focus({preventScroll:true});
  if(listFocus&&document.activeElement===document.body)$("entries").querySelector<HTMLElement>('[data-focus-entry="'+CSS.escape(listFocus)+'"]')?.focus({preventScroll:true}); 
  const canPick=ready&&!busy&&(!head||view(head,now).mode==="finished");
  html("taskRows",s.tasks.size?[...s.tasks].sort((x,y)=>y[1]-x[1]).map(([id,t])=>
    '<li><span><i class="'+identityColor(id)+'"></i>'+esc(name(id))+'</span><strong>' +duration(t)+'</strong>'+
    (title.has(id)&&t>=60000&&!partial()?'<button type="button" data-slip="'+esc(id)+'" data-amount="'+Math.floor(t/60000)+'">专注码</button>':"")+
    (canPick&&choices.has(id)?'<button type="button" data-pick-task="'+esc(id)+'" aria-label="'+esc(tr("选中并准备专注：","Prepare focus for ")+name(id))+'">'+tr("接着做","Pick up")+'</button>':"")+'</li>' ).join(""):'<li class="subtle">'+tr("有记录后按事项汇总","Task totals appear here")+'</li>');
  if(!$("chart").childElementCount){
    $("chart").innerHTML='<div class="days">'+Array.from({length:7},()=>'<button type="button"><small></small><i><b></b></i><span></span></button>').join("")+'</div>';
  }
  const peak=Math.max(60_000,...stats.map(r=>r.ms));
  stats.forEach((x,i)=>{
    const item=$("chart").firstElementChild!.children[i] as HTMLButtonElement;item.dataset.date=x.day;
    const label=x.day===latestDay?tr("今日","Today"):x.day.slice(5).replace("-","/");
    item.setAttribute("aria-pressed",String(x.day===day));item.setAttribute("aria-label",x.day+" · "+duration(x.ms,true));
    item.title=item.getAttribute("aria-label")!;
    item.querySelector("small")!.textContent=x.ms<1?"–":x.ms<60000?tr("<1分","<1m"):Math.floor(x.ms/60000)+tr("分","m");
    item.querySelector("b")!.style.height=(x.ms?Math.max(8,x.ms/peak*100):0)+"%";
    item.querySelector("span")!.textContent=label;
  });
}

function bindText(){
  document.documentElement.lang=tr("zh-CN","en");
  gardenTone();garden("gardenLandscape");
  update("gardenTitle",tr("专注分布","Focus timeline"));update("gardenRatioLabel",tr("目标进度","Goal progress"));
  update("title",tr("专注日志","Focus journal"));
  update("tagline",tr("按日看时段，按月看时间投入。","Daily intervals and monthly focus trends."));
  update("timerTitle",tr("番茄钟","Focus timer"));
  update("detailTitle",tr("当天时段","Focus intervals"));
  update("hideTimer",fromMenu?"×":phoneJournal293?tr("日志与分析","Journal & analysis"):tr("返回日志","Back to journal"));
  update("emptyCopy",day===latestDay?tr("今天还没有专注记录。开始一轮后，这里会显示起止时间和实际用时。","No focus yet. Start a round to record the actual time and its range."):
    tr("这一天没有专注记录。","No focus recorded on this day."));
  update("emptyAction",tr("开始一轮专注","Start a focus round"));
  update("taskTitle",tr("按事项或文件夹","By task or folder"));
  update("journalNoteFind",tr("随手记","Notes"));toolsLabel27(false);update("weekTitle",tr("截至这天的 7 日趋势","Seven days through this date"));
  update("dayView",tr("单日","Day"));update("monthView",tr("月度","Month"));
  update("dayComparisonTitle",tr("计划与实际","Plan vs logged focus"));
  update("currentMonth",tr("本月","This month"));
  button("previousMonth").setAttribute("aria-label",tr("上个月","Previous month"));
  button("nextMonth").setAttribute("aria-label",tr("下个月","Next month"));
  update("today",tr("今天","Today"));
  update("notes",tr("时间按北京时间（UTC+8）。暂停和休息不计入；跨午夜按当天实际区间记录。","Times shown in Beijing time (UTC+8). Pauses and breaks are excluded. Sessions crossing midnight are split by day."));
  update("timerNote",tr("切页继续计时。页面内到点弹窗，前台声音需浏览器允许。","Leaving the page does not pause the timer. Pause before you leave. Sound works only in the foreground when allowed."));
  update("chooseText",fromMenu?tr("关联事项（可选）","Linked task (optional)"):tr("专注归属","Focus assignment"));timerOptions.refresh();logs.controls();manual.bind();
  dateInput.setAttribute("aria-label",tr("切换日期","Choose date"));
  for(const [id,value] of [["previous",tr("前一天","Previous day")],["next",tr("后一天","Next day")],["hideTimer",phoneJournal293?tr("日志与分析","Journal & analysis"):tr("收起计时器","Hide timer")]])button(id).setAttribute("aria-label",value);
  if(phoneJournal293)button("hideTimer").setAttribute("aria-controls","journal");
}
const alarm=alarms(tr,ping,c=>{gain();void act(c)},$("logResearchNotes"),()=>fromMenu||document.body.classList.contains("zen")||(phoneJournal293&&mobileOpen)||(modeView==="day"&&day===latestDay),r=>choices.has(r.taskId)?()=>openLater28(r):undefined,{
 tail:r=>{if(r.id!==head?.id||!natural(r))return;tailSheet(r,correctionBook?.tails.rows.get(r.id),tr,afterExtra29)},
 adaptive:value=>{adaptive29=value;paint()},laterCount:captureFinder.laterCount,openLaterNotes:round=>void captureFinder.open({round}),folderLabel:r=>roundName(r)
});
function afterExtra29(){alertUser(tr("已核对计入时间；原番茄与目标不变。","Counted time updated. The timer and goal are unchanged."),true);void read()}
$("tailRows29").onclick=e=>{
 const id=(e.target as Element).closest<HTMLButtonElement>("button[data-tail29]")?.dataset.tail29;
 const row=id&&correctionBook?.tails.rows.get(id);if(row&&row.end!==null)tailSheet(row.raw,row,tr,afterExtra29,true);
};
function gain(){wakeSound()}
function ping(){ring(head?.cycle?.tone)}
function reveal(wanted:boolean){
  if(fromMenu)return;
  mobileOpen=wanted;
  setJournalPane293();
  paint();
  if(wanted){$("timer").scrollIntoView({block:"nearest"});button("hideTimer").focus({preventScroll:true})}
}
function setJournalPane293(){
  document.body.classList.toggle("timerOpen",mobileOpen);
  button("showTimer").setAttribute("aria-expanded",String(mobileOpen));
}
function paint(){
  const {at:now,backwards}=clock(),today=bjDay(now);
  if(today!==latestDay){
    const follow=day===latestDay;
    if(follow)day=today;
    if(modeView==="month"&&month===latestDay.slice(0,7))month=today.slice(0,7);
    latestDay=today;
    if(follow&&historical){void readHistorical();return}
  }
  const t=head?view(head,now):undefined, mode=t?.mode??"idle";
  if(document.body.dataset.focusMode26!==mode)document.body.dataset.focusMode26=mode;
  const clockError=backwards||t?.clockError;
  if(ready&&!busy&&!document.hidden&&head&&!head.closed&&t?.done&&!clockError&&sealAttempt!==head.rev){
    sealAttempt=head.rev;void act("seal",alarm.beforeSeal(head,now));return;
  }
  const on=mode==="running"||mode==="paused"||mode==="rest";
  const configured=timerOptions.value(),up=mode!=="rest"&&(on?!!t?.stopwatch:configured===0);
  const remaining=mode==="rest"?t!.rest:on?up?Math.floor(t!.elapsed/1000)*1000:t!.remaining:configured??FOCUS;
  const extendOK=!!head&&!!t&&canExtend(head,t);
  if(ready&&!busy)alarm.watch(clockError?undefined:head,now);
  const available=ready&&!busy;
  const readyClock=ready&&!on&&configured!==undefined&&!clockError;
  const timerText=readyClock?display(remaining):"";
  update("showTimer",phoneJournal293?tr("专注","Focus")+((on||timerText)?" · "+display(remaining):""):
    on?(mode==="paused"?tr("暂停 · ","Paused · "):mode==="rest"?tr("休息 · ","Break · "):"")+display(remaining):
      tr("番茄钟","Focus timer")+(timerText?" · "+timerText:""));
  const visibleStatus=on?(mode==="paused"?tr("暂停中 ","Paused "):mode==="rest"?tr("休息中 ","Resting "):tr("专注中 ","Focusing "))+display(remaining):"";
  button("showTimer").setAttribute("aria-label",phoneJournal293?tr("返回专注","Back to focus")+(visibleStatus?" · "+visibleStatus:timerText?" · "+timerText+tr("，未开始",", not started"):""):
    on?visibleStatus:tr("打开番茄钟","Open focus timer")+(timerText?" · "+timerText+tr("，未开始",", not started"):""));
  const select=$<HTMLSelectElement>("target");
  $("chooseLabel").hidden=on;$("logTimerOptions").hidden=on;
  for(const input of $("logTimerOptions").querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>("input,select,button"))input.disabled=!available;
  $("subject").hidden=!on;
  button("later28").hidden=fromMenu||mode!=="finished"||!head?.closed||!choices.has(head.taskId);
  assign("later28",busy);
  update("later28",tr("为同一事项续排","Schedule another block"));
  if(on&&head)update("subject",mode==="rest"?tr("喝口水，放松一下","Take a moment to rest"):
    roundName(head)+(head.stage?" · "+head.stage.day.slice(5).replace("-","/")+" "+head.stage.from+"–"+head.stage.to:""));
  const chosenFolder=folderIdFromKey(picked),missingFolder=!!chosenFolder&&!folderChoices.has(chosenFolder);
  const item=(id:string,text:string)=>'<option value="'+esc(id)+'">'+esc(text)+'</option>';
  const options=item(free,tr("自由专注（不关联）","Untitled focus (unlinked)"))+
    (!fromMenu&&choices.size?'<optgroup label="'+tr("关联事项","Link a task")+'">':"")+
    [...choices].map(([id,text])=>item(id,text)).join("")+(!fromMenu&&choices.size?'</optgroup>':"")+
    (!fromMenu&&(folderChoices.size||missingFolder)?'<optgroup label="'+tr("只关联文件夹","Folder only")+'">'+
      [...folderChoices].map(([id,text])=>item(folderFocusKey(id),text)).join("")+
      (missingFolder?item(picked,tr("文件夹不可用，请重选","Folder unavailable; choose again")):"")+'</optgroup>':"");
  html("target",options);
  const missingMenuTask=fromMenu&&!!nt.context.task&&!choices.has(nt.context.task);
  if(ready&&!fromMenu&&!chosenFolder&&picked!==free&&!choices.has(picked))picked=free;
  const option=choices.has(picked)||chosenFolder?picked:free;
  if(select.value!==option)select.value=option;
  assign("target",!available||fromMenu);
  const status=mode==="running"?tr("正在专注","Focusing"):mode==="paused"?tr("已暂停","Paused"):mode==="rest"?tr("休息中","On a break"):
    mode==="finished"?(head?.restUntil?tr("休息结束","Break finished"):tr("本轮记录 ","Recorded ")+duration(t!.elapsed,true)):configured===0?tr("正计时 · 由你结束","Count up · stop manually"):configured===undefined?tr("请输入有效分钟","Enter a valid duration"):duration(configured);
  update("mode",clockError?tr("时钟回退；已确认时间不扣减，校准后继续","Clock moved backwards. Check it before continuing."):
    !on&&missingFolder?tr("该文件夹不可用，请选择另一个文件夹或自由专注。","Folder unavailable; choose a different folder or free focus."):
    !on&&missingMenuTask?tr("该事项不可见；可在日志页开启自由专注。","Task unavailable. Open the journal for unlinked focus."):((on&&head?.cycle&&head.cycle.rounds>1)?status+" · "+head.cycle.step+" / "+head.cycle.rounds:status));
  const dial=$("dial");
  const hiddenDial=!on&&!readyClock;
  if(dial.hidden!==hiddenDial)dial.hidden=hiddenDial;
  const pane=$("timerPane");
  if(pane.dataset.readyClock291!==String(readyClock))pane.dataset.readyClock291=String(readyClock);
  const important=String(!!(clockError||missingMenuTask||missingFolder||configured===undefined));
  if($("mode").dataset.important291!==important)$("mode").dataset.important291=important;
  const digitText=ready&&(on||configured!==undefined)?display(remaining):"--:--";
  const wideDigits=String(digitText.length>5);
  if(dial.dataset.wide291!==wideDigits)dial.dataset.wide291=wideDigits;
  update("digits",digitText);
  $("fill").parentElement!.hidden=up;
  const total=mode==="rest"?restMins(head)*60000:on?t!.limit:configured??FOCUS;
  $("fill").style.width=(total?Math.max(0,100*(1-remaining/total)):0)+"%";
  $("timerPane").dataset.mode=mode;
  const progress=total&&!up&&ready?Math.min(1,Math.max(0,1-remaining/total)):0;
  $("dial").style.setProperty("--turn",progress*360+"deg");
  const eta=new Date(now+remaining+8*3600000).toISOString().slice(11,16);
  update("dialNote",!ready||clockError?"":!on?(up?tr("正计时 · 未开始","Count up · not started"):
    mode==="finished"?tr("下一轮 · 未开始","Next round · not started"):tr("未开始","Not started")):up?tr("累计用时","Elapsed"):mode==="paused"?
    tr("已计时 ","Logged ")+display(Math.floor(t!.elapsed/1000)*1000):
    tr("预计 ","Until ")+eta+tr(" 结束",""));
  const zen=document.body.classList.contains("zen");
  if(zen&&on&&head){
    update("timerTitle",mode==="rest"?tr("休息","Break"):up?tr("正计时","Stopwatch"):duration(t!.limit));
  }else update("timerTitle",tr("番茄钟","Focus timer"));
  update("zen",zen?tr("返回日志","Back to log"):tr("沉浸","Focus view"));
  button("zen").hidden=fromMenu;
  const suggested=adaptive29&&mode==="finished"&&head&&!head.restUntil?suggestBreak(effectiveMs(head,records())):undefined;
  const canTail=mode==="finished"&&head&&natural(head)&&!head.restUntil&&!correctionBook?.tails.rows.get(head.id)?.end;
  const switchable=(mode==="running"||mode==="paused")&&(fromMenu?!!nt.context.task&&choices.has(nt.context.task)&&nt.context.task!==head?.taskId:
    [...choices.keys()].some(id=>id!==head?.taskId));
  const state=[mode,available,ready,busy,clockError,missingMenuTask,missingFolder,switchable,head?.restUntil,head?.rev,configured,extendOK,canTail,suggested,nt.context.language].join(":");
  if(toneKey!==state){
    toneKey=state;
    const btn=(id:string,s:string,secondary=false)=>'<button type="button" data-act="'+id+'" class="'+(secondary?'secondary':'primary')+'" '+(!available||clockError||id==="start"&&(missingMenuTask||missingFolder||configured===undefined)?'disabled':'')+'>'+s+'</button>';
    const controls=mode==="rest"?btn("skip",tr("结束休息","End break")):on?
      btn(mode==="paused"?"continue":"pause",mode==="paused"?tr("继续","Resume"):tr("暂停","Pause"))+btn("finish",tr("提前结束","Finish now"),true)+(switchable?btn("switch297",tr("切换事项","Switch task"),true):""):
      btn("start",configured===0?tr("开始正计时","Count up"):configured===undefined?tr("开始","Start"):tr("开始 ","Start ")+duration(configured))+
        (hasNext(head,now)?btn("nextRound",tr("下一轮","Next round"),true):"")+
        (extendOK?btn("extend",tr("延长 5 分钟","Extend 5 min"),true):"")+
        (mode==="finished"&&!head?.restUntil?btn("rest",tr("休息 "+restMins(head)+" 分钟","Break "+restMins(head)+" min"),true):"")+
        (suggested!==undefined&&suggested!==restMins(head)?btn("rest:"+suggested,tr("建议休息 "+suggested+" 分钟","Suggested break "+suggested+" min"),true):"")+
        (canTail?btn("tail29",tr("补记到点后","Confirm extra focus"),true):"");
    html("controls",ready?controls:'<button type="button" class="secondary" data-act="check">'+tr("重新核对","Check again")+'</button>');
  }
  pins29.paint();badge.paint();outcome.paint();rail.paint();document.body.dataset.quickTimer=rail.visible()?"yes":"no";research.paint();
  if(!fromMenu&&!zen&&(!narrow.matches||!mobileOpen))paintInsights(now);
}
async function loadLedger(){
  if(fromMenu)return;
  const n=++statsIndex,first=firstHistory();
  if(!ledgerReady){loading=true;paint()}
  try{
    const [rows,book,overlay]=await Promise.all([checkedHistory(first,head),readManual().catch(()=>undefined),readExclusions().catch(()=>undefined)]);
    const q=await readRoundOutcomes([...rows.records,...(head?[head]:[])]).catch(()=>undefined);
    const corrections=await readCorrections([...rows.records,...(book?.rounds??[]),...(head?[head]:[])]);
    if(n!==statsIndex)return;dayResults=q?.rows??new Map();correctionBook=corrections;
    const list=overlay?applyExclusions(rows.records,overlay,head):undefined;rawArchives=rows.records;archives=list?.records??rows.records;excludedRows=list?.rows??[];excludedIds28=new Set(excludedRows.filter(x=>x.state==="excluded").map(x=>x.round.id));excludePartial=list?.unavailable??1;manualBook=book;manualPartial=!book;unavailable=rows.unavailable;include=first;ledgerReady=true;
  }catch{if(n!==statsIndex)return;ledgerReady=false}
  loading=false;paint();void researchHistory.refresh();
}
async function loadPlans(b:Board,n:number){
  try{
    const r=await readComparisonPlans(b);if(n!==syncIndex||busy)return;
    insights.usePlan(b,r.plans,r.unavailable);currentPlan=r.unavailable?undefined:{b,p:r.plans};
  }catch{
    if(n!==syncIndex||busy)return;
    insights.usePlan();currentPlan=undefined;
  }
  paint();
}
async function read(headOnly=false){
  if(busy)return;
  const n=++syncIndex;
  try{
    const status=await readHead();
    if(n!==syncIndex||busy)return;
    if(headOnly&&ready&&status?.rev===head?.rev)return;
    const data=await nt.data();
    if(n!==syncIndex||busy)return;
    if(!ready&&!fromMenu&&picked===free&&status?.folderId)picked=folderFocusKey(status.folderId);
    head=status;ready=true;void studio?.readGoal();
    const board=new Board(data);title=new Map(data.tasks.map(t=>[t.id,t.title]));
    folderChoices=fromMenu?new Map():focusFolderChoices(board);ownerNames=focusOwnerNames(board,title,tr);
    research.paint();research.check();choices=new Map(data.tasks.filter(t=>t.done_at===null&&!t.dropped&&t.status!=="done").map(t=>[t.id,t.title]));
    if(fromMenu&&nt.context.task&&title.has(nt.context.task)&&!choices.has(nt.context.task))choices.set(nt.context.task,title.get(nt.context.task)!);
    if(!fromMenu){void loadPlans(board,n);void pins29.sync()}
  }catch{
    if(n!==syncIndex||busy)return;
    ready=false;folderChoices=new Map();ownerNames=new Map();if(!fromMenu)insights.usePlan();
    alertUser(tr("未读到计时状态。请点『重新核对』。","Timer unavailable. Check again."));
  }
  paint();void badge.refresh();await loadLedger();
}
async function act(command:string,ticket?:EndTicket,planned?:Target,preset?:Pin){
  if(command==="check"){alertUser("");sealAttempt="";await read();return}
  if(!ready||busy)return;
  if(command==="tail29"){if(head&&natural(head)&&head.restUntil===undefined)tailSheet(head,correctionBook?.tails.rows.get(head.id),tr,afterExtra29);return}
  const limit=preset?.limit??timerOptions.value();
  if(command==="start"&&limit===undefined)return;
  if(command==="start"&&!preset)try{timerOptions.cycle()}catch{alertUser(tr("检查循环设置：休息 1–60 分钟，轮数 1–12","Check cycle settings"));return}
  if(["start","rest","continue","extend","nextRound"].includes(command)||command.startsWith("rest:"))gain();
  const {at,backwards}=clock();
  if(backwards){alertUser(tr("时钟回退，请先校准。","Device clock moved backwards. Check it."));return}
  busy=true;syncIndex++;if(command!=="seal")alertUser("");paint();
  try{

    const chosen=command==="nextRound"?head?.folderId:command==="start"&&!planned&&!preset?folderIdFromKey(picked):undefined;
    if(chosen&&!focusFolderPath(new Board(await nt.data()),chosen)){
      alertUser(tr("该文件夹不可用，未开始。请重新选择。","Folder unavailable. No timer started; choose again."));return;
    }
    if(command==="nextRound"&&head&&head.taskId!==free&&(!choices.has(head.taskId)||!(await nt.data()).tasks.some(x=>x.id===head!.taskId&&x.done_at===null&&!x.dropped)))throw new FocusConflict();
    if(planned&&!((await rereadBlocks(clock().at)).some(o=>equalOffer(planned,o.target))))throw new FocusConflict();
    const began=command==="nextRound"||planned?clock().at:at;
    if(planned?.stage){
      const p=planned.stage,t=began-midnight(p.day);
      if(t<minutes(p.from)*60_000||t>=minutes(p.to)*60_000)throw new FocusConflict();
    }
    if(command==="extend"&&head&&!await canReopen29(head)){alertUser(tr("这轮已有额外补记。若要延长，先从日志撤销该笔补记。","Undo the extra focus in the journal before extending this round."));return}
    if(preset&&!(await nt.data()).tasks.some(t=>t.id===preset.taskId&&t.done_at===null&&!t.dropped&&t.status!=="done"))throw new FocusConflict();
    const target:Action|Start=command==="nextRound"&&head?following(head):command==="start"?
      preset?{taskId:preset.taskId,limit:preset.limit}:{...(planned??startOwner(picked)),limit,cycle:timerOptions.cycle()}:command as Action;
    head=await submit(head,target,began);
    if(command==="seal")alarm.sealed(ticket,head,clock().at);else void alarm.schedule(head);
    if(command==="extend")void nt.storage.set("flow24:pause:"+head.id+":"+(head.runs.length-1),99).catch(()=>{});
    if(command==="start"){
      if(planned||preset){picked=(planned??preset)!.taskId;if(narrow.matches)reveal(true)}
      if(!preset)void timerOptions.commit();
      if(modeView==="day"){day=bjDay(at);month=day.slice(0,7)}
    }
  }catch(e){
    alertUser(e instanceof ArchiveClosedForExtension?tr("本轮已归档，不能延长。可以开始新一轮。","This round is already archived. You can start a new round."):
      e instanceof ArchiveConflict?tr("同一轮的归档内容不一致；两份记录均已保留。","Archive differs for this session. Both records were kept."):
      e instanceof FocusConflict?tr("计时已变化，请核对后再操作。","Timer changed. Check it before taking another action."):
      e instanceof ClockChanged?tr("系统时间回退，请先校准。","Check device time before continuing."):
      tr("未确认保存，不会自动重试。当前状态请以回读为准。","Save unconfirmed. No automatic retry; check the saved state."));
  }finally{busy=false;paint()}
  await read();
}
let askingSwitch297=false;
async function requestSwitch297(planned?:Target){
  const old=head,limit=timerOptions.value();
  if(askingSwitch297||busy||!ready||!old||limit===undefined)return;
  const v=view(old,clock().at);
  if(v.mode!=="running"&&v.mode!=="paused")return;
  let cycle;try{cycle=timerOptions.cycle()}catch{alertUser(tr("请先核对循环设置。","Check the cycle settings first."));return}
  const offered=planned??(fromMenu&&nt.context.task?{taskId:nt.context.task}:undefined);
  const targets=(offered?[offered]:[...choices.keys()].map(taskId=>({taskId})))
    .filter(t=>t.taskId!==old.taskId&&choices.has(t.taskId))
    .map(t=>({request:{...t,limit,cycle},label:name(t.taskId)}));
  askingSwitch297=true;
  try{
    const pickedTarget=await askSwitch297(tr,roundName(old),targets);
    if(!pickedTarget||busy||!ready)return;
    busy=true;syncIndex++;paint();
    let reply:Awaited<ReturnType<typeof switchFocus297>>;
    try{
      reply=await switchFocus297(old,pickedTarget,()=>clock().at,async()=>{
        if(clock().backwards)return false;
        if(!(await nt.data()).tasks.some(t=>t.id===pickedTarget.taskId&&t.done_at===null&&!t.dropped&&t.status!=="done"))return false;
        return !planned?.stage||(await rereadBlocks(clock().at)).some(o=>equalOffer(planned,o.target));
      },closed=>{head=closed;void alarm.schedule(closed)});
      if(reply.kind==="started"&&reply.round){head=reply.round;picked=pickedTarget.taskId;gain();void alarm.schedule(head);if(narrow.matches)reveal(true)}
    }finally{busy=false}
    await read();
    alertUser(switchMessage297(reply.kind,tr));paint();
  }finally{askingSwitch297=false}
}
$("controls").onclick=e=>{
  const a=(e.target as Element).closest<HTMLButtonElement>("[data-act]")?.dataset.act;
  if(a==="switch297")void requestSwitch297();else if(a)void act(a);
};
function toggleZen(){
  const zen=document.body.classList.toggle("zen");
  button("zen").setAttribute("aria-pressed",String(zen));
  paint();
  button("zen").focus({preventScroll:true});
  button("zen").scrollIntoView({block:"nearest"});
}
button("zen").onclick=toggleZen;
$("showTimer").onclick=()=>{reveal(!mobileOpen);if(!narrow.matches)$("timer").scrollIntoView({block:"nearest"})};
$("emptyAction").onclick=()=>{reveal(true);if(!narrow.matches)$("timer").querySelector("select")?.focus({preventScroll:true})};
$("hideTimer").onclick=()=>{if(fromMenu)void nt.ui.close();else{reveal(false);if(rail.visible())rail.moreFocus();else button("showTimer").focus()}};
dateInput.onchange=()=>pickPeriod(dateInput.value);
$("previous").onclick=()=>pickPeriod(bjDay(midnight(day)-DAY));
$("next").onclick=()=>pickPeriod(bjDay(midnight(day)+DAY));
$("today").onclick=()=>pickPeriod(bjDay(clock().at));
$("dayView").onclick=()=>setMode("day");
$("moreEntries27").onclick=()=>{allEntries27=!allEntries27;paint()};
$("monthView").onclick=()=>setMode("month");
$("previousMonth").onclick=()=>moveMonth(stepMonth(month,-1));
$("nextMonth").onclick=()=>moveMonth(stepMonth(month,1));
$("currentMonth").onclick=()=>moveMonth(bjDay(clock().at).slice(0,7));
$("monthDays").onclick=e=>{
  const selected=(e.target as HTMLElement).closest<HTMLButtonElement>("[data-month-day]")?.dataset.monthDay;
  if(selected){pickPeriod(selected);button("dayView").focus({preventScroll:true})}
};
$("chart").onclick=e=>{const d=(e.target as HTMLElement).closest<HTMLButtonElement>("[data-date]")?.dataset.date;if(d)pickPeriod(d)};
$<HTMLSelectElement>("target").onchange=e=>{picked=(e.target as HTMLSelectElement).value;paint()};
function sync(){
  if(!document.hidden)void alarm.settings();
  clearTimeout(refreshHandle);
  if(!document.hidden)refreshHandle=window.setTimeout(()=>void read(),100);
}
nt.on("context",()=>{bindText();sync()});
nt.on("data",sync);
document.addEventListener("visibilitychange",sync);
window.addEventListener("focus",sync);
setInterval(()=>{if(!document.hidden&&!busy)void read(true)},7000);
narrow.addEventListener("change",()=>paint());
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&document.body.classList.contains("zen")){toggleZen();return}
  if(e.key==="Escape"&&mobileOpen&&!fromMenu&&!document.querySelector("dialog[open]")){reveal(false);if(rail.visible())rail.moreFocus()}});
setInterval(()=>{if(!document.hidden)paint()},1000);

setJournalPane293();bindText();paint();void timerOptions.sync();void read();


