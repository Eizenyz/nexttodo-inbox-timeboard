import {alarms} from "./alarm";
import {askSwitch297} from "./focus-switch-ui297";
import {switchFocus297,switchMessage297} from "./focus-switch297";
import type {EndTicket} from "./alarm-ticket";
import {wakeSound,ring} from "./flow24";
import {following,restMins,hasNext} from "./focus";
import {readManual} from "./focus-backfill";
import {applyExclusions,readExclusions} from "./focus-exclusion";
import {readCorrections,projectCorrections,type CorrectionBook} from "./focus-correction";
import {followupSheet} from "./focus-next-ui";
import "./focus28.css";
import {tailSheet} from "./focus-tools-ui29";
import {natural,canReopen29} from "./focus-extra";
import {effectiveMs,suggestBreak} from "./focus-tools29";
import "./focus.css";
import "./focus-board27.css";
import "./presets.css";
import {installFocusRail} from "./focus-rail";
import {installCaptureSearch} from "./focus-note-finder";
import {installReviewBadge} from "./focus-review-badge";
import {installRoundResult} from "./focus-result-ui";
import {installResearchNotes} from "./focus-research-ui";
import {Board,esc,tr,type Item} from "./data";
import {focusFolderChoices,focusFolderPath,focusOwnerLabel,focusOwnerNames} from "./focus-folders";
import {readHead,checkedHistory,submit,view,bjDay,DAY,FOCUS,canExtend,FocusConflict,ArchiveConflict,ArchiveClosedForExtension,ClockChanged,createFocusClock,folderIdFromKey,focusOwnerKey,type Round,type Target,type Start,type Action} from "./focus";
import {activeSpans} from "./ledger";
import {installTimerOptions} from "./focus-options";
import type {Stage} from "./progress";

type Source={tasks:Item[];open:Item[];stages:(id:string)=>Stage[];day:string};
const text=(id:string,value:string)=>{const e=document.getElementById(id)!;if(e.textContent!==value)e.textContent=value};
const two=(n:number)=>String(n).padStart(2,"0");
const digit=(ms:number,up=false)=>{const n=(up?Math.floor:Math.ceil)(ms/1000);return two(Math.floor(n/60))+":"+two(n%60)};
function duration(ms:number){
  const m=Math.floor(ms/60000), h=Math.floor(m/60), sec=Math.floor(ms/1000)%60;
  if(!m)return ms?sec?sec+tr(" 秒","s"):tr("不足 1 秒","<1s"):tr("0 分钟","0 min");
  return (h?h+tr(" 小时 ","h "):"")+(m%60||!h?(m%60)+tr(" 分钟"," min"):"")+
    (sec?" "+sec+tr(" 秒","s"):"");
}
const timerGlyph='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="14" r="8.5"/><path d="M10 2h4m-2 3V2m8 3-2 2m-6 7 3-4"/></svg>';
const identity=(t?:Target)=>JSON.stringify([t?focusOwnerKey(t):undefined,t?.stage?.day,t?.stage?.key,t?.stage?.from,t?.stage?.to]);
const targetOf=(id:string,s:Stage):Target=>({taskId:id,stage:{key:s.key,...s.slot}});
const slot=(t:Target)=>t.stage?t.stage.day.slice(5).replace("-","/")+" · "+t.stage.from+"–"+t.stage.to:"";
export const focusAction=(s:Stage)=>'<button type="button" class="focusStage" data-focus-stage="'+esc(s.key)+'" title="'+tr("按当前设置开始专注","Start with current timer setting")+'" aria-label="'+tr("开始专注 ","Start focus ")+s.slot.from+"–"+s.slot.to+'">'+tr("专注","Focus")+'</button>';

export function installFocus(source:()=>Source,liveTitle:(id:string)=>string|undefined){
  let corrections:CorrectionBook|undefined,adaptive29=false;
  const el=(id:string)=>document.getElementById(id)!;
  const panel=document.createElement("dialog");
  panel.id="focusPanel";panel.setAttribute("aria-labelledby","focusHeading");
  panel.innerHTML='<header><h2 id="focusHeading"></h2><button id="focusClose" type="button">×</button></header>'+
    '<div id="focusAlert" role="status" hidden></div><p id="focusIntegrity" hidden></p>'+
    '<div id="focusBox"><select id="focusTarget"></select><div id="focusTimerOptions" class="focusTimerOptions"></div><div id="focusSubject" hidden></div>'+
    '<div id="focusMode" role="status"></div><div role="timer" id="focusDigits"></div>'+
    '<div class="focusRail"><div id="focusFill"></div></div><div id="focusButtons"></div></div>'+
    '<div id="boardResearchNotes"></div><div id="boardRoundResult"></div><details id="focusHistory27"><summary></summary><div id="focusSummary"><div><div id="focusDay"></div><strong id="focusTotal"></strong></div><span id="focusCount"></span></div>'+
    '<div id="focusChart"></div><div id="focusList"></div><div id="focusNote"></div></details>';
  document.body.appendChild(panel);
  const history=el("focusHistory27") as HTMLDetailsElement;
  history.addEventListener("toggle",()=>{
    if(history.open&&panel.open){unread=true;void sync()}
  });
  const select=el("focusTarget") as HTMLSelectElement;
  const entries=["focusDesk","focusMobile"].map(id=>el(id) as HTMLButtonElement);
  for(const button of entries){
    button.setAttribute("aria-haspopup","dialog");button.innerHTML=timerGlyph+"<span></span>";
    button.onclick=()=>void open();
  }
  el("focusClose").onclick=()=>panel.close();panel.addEventListener("close",()=>{research.paint();render();if(rail.visible())rail.moreFocus()});
  let head:Round|undefined,archives:Round[]=[],ready=false,busy=false,opening=false,serial=0,unread=false;
  const clock=createFocusClock();let sealAttempt="", unavailable=0;
  let selectedDay="",picked:Target|undefined,options:Target[]=[],labels=new Map<string,string>(),knownFolders=new Map<string,string>(),ownerNames=new Map<string,string>();
  let lastMode="",lastStats="",lastDate="",latest="",askingSwitch297=false;
  const name=(id:string)=>focusOwnerLabel({taskId:id,folderId:folderIdFromKey(id)},ownerNames,tr);
  const roundName=(r:Target)=>focusOwnerLabel(r,ownerNames,tr);
  const setup=installTimerOptions(el("focusTimerOptions"),tr,()=>{lastMode="";render()});
  const captureFinder=installCaptureSearch(tr,()=>{research.check();void badge.refresh(true)});
  const badge=installReviewBadge(el("boardCaptureQueue") as HTMLButtonElement,tr,()=>{
    const mode=head?view(head,clock().at).mode:"idle";
    return {ready,round:head,running:mode==="running"||mode==="paused"};
  },()=>void captureFinder.open({pending:true}));
  const outcome=installRoundResult(el("boardRoundResult"),tr,()=>({
    round:head,ready:ready&&panel.open,visible:!!head&&labels.has(head.taskId)
  }),()=>{});
  const research=installResearchNotes(el("boardResearchNotes"),tr,()=>{
    const mode=head?view(head,clock().at).mode:"idle";
    const held=mode==="running"||mode==="paused"||mode==="rest";
    const who=held?head?.taskId:picked?.taskId??head?.taskId;
    return {ready:ready&&panel.open,round:head&&(head.taskId==="free"||labels.has(head.taskId))?head:undefined,capture:mode==="running"||mode==="paused",
      task:who&&labels.has(who)?who:undefined};
  },()=>{},taskId=>void captureFinder.open({taskId}));
  const titleOf=(id:string)=>id==="free"?tr("自由专注","Untitled focus"):liveTitle(id);
  const rail=installFocusRail(el("boardFocusRail"),tr,()=>{
    const now=clock(),v=head?view(head,now.at):undefined;
    const mode=v?.mode==="running"||v?.mode==="paused"?v.mode:"idle";
    const owner=head?(head.folderId?roundName(head):titleOf(head.taskId)):undefined;
    return {round:head,mode,digits:v?digit(v.stopwatch?v.elapsed:v.remaining,v.stopwatch):"",owner:owner??tr("事项不可见","Unavailable task"),
      permitted:!!owner,show:ready,enabled:ready&&!busy&&!opening&&!now.backwards&&!v?.clockError};
  },{toggle:m=>{if(m==="paused")soundOn();void perform(m==="paused"?"continue":"pause")},details:()=>void open(),recorded:()=>research.check()});
  const startRequest=(target:Target):Start|undefined=>{
    const limit=setup.value();
    if(limit===undefined)return;
    try{return {...target,limit,cycle:setup.cycle()}}catch{warning(tr("请检查循环设置","Check cycle settings"));return}
  };
  const warning=(msg="")=>{el("focusAlert").hidden=!msg;text("focusAlert",msg)};
  function soundOn(){wakeSound()}
  const alarm=alarms(tr,bell,c=>{soundOn();if(c==="nextRound"){
    if(!head||!source().tasks.some(t=>t.id===head!.taskId&&t.done_at===null&&!t.dropped)&&head.taskId!=="free"){warning(tr("事项已变化","Task changed"));return}
    void perform(following(head))
  }else void perform(c)},el("focusBox"),()=>!document.querySelector("#edit[open],#slotChooser[open]"),r=>
    r.closed&&source().tasks.some(t=>t.id===r.taskId&&t.done_at===null&&!t.dropped)?()=>
      followupSheet(r,name(r.taskId),tr,()=>{warning(tr("已添加同一事项的额外排程段。","Added a block for the same task."));window.dispatchEvent(new Event("focus28-plan-change"));void sync()}):undefined,{tail:r=>{
    if(r.id===head?.id&&natural(r))tailSheet(r,corrections?.tails.rows.get(r.id),tr,()=>{warning(tr("已核对补记。","Extra focus saved."));void sync()});
  },adaptive:value=>{adaptive29=value;render()},laterCount:captureFinder.laterCount,openLaterNotes:round=>void captureFinder.open({round}),folderLabel:r=>roundName(r)});
  function bell(){ring(head?.cycle?.tone)}
  function choices(){
    const data=source();
    labels=new Map(data.tasks.map(t=>[t.id,t.title]));
    const names:string[]=[];
    options=[];
    const add=(t:Target,n:string)=>{options.push(t);names.push(n)};
    const byDay=data.open.map(t=>({t,slots:data.stages(t.id)})).sort((a,b)=>Number(Boolean(b.slots.length))-Number(Boolean(a.slots.length)));
    add({taskId:"free"},tr("自由专注（不关联）","Untitled focus (unlinked)"));
    for(const {t,slots} of byDay){
      add({taskId:t.id},t.title);
      for(const s of slots)add(targetOf(t.id,s),t.title+" · "+s.slot.from+"–"+s.slot.to+" ("+data.day.slice(5)+")");
    }
    const folderStart=names.length;
    for(const [folderId,label] of knownFolders)add({taskId:"free",folderId},label);
    const missingFolder=!!picked?.folderId&&!knownFolders.has(picked.folderId);
    let selected=options.findIndex(o=>identity(o)===identity(picked));
    if(selected<0&&picked&&!missingFolder)selected=options.findIndex(o=>!o.stage&&!o.folderId&&o.taskId===picked!.taskId);
    const item=(s:string,i:number)=>'<option value="'+i+'">'+esc(s)+'</option>';
    const html='<option value="">'+tr("选择专注归属","Choose focus assignment")+'</option>'+item(names[0],0)+
      (folderStart>1?'<optgroup label="'+tr("关联事项或分段","Task or block")+'">'+names.slice(1,folderStart).map((s,i)=>item(s,i+1)).join("")+'</optgroup>':"")+
      (knownFolders.size?'<optgroup label="'+tr("只关联文件夹","Folder only")+'">'+names.slice(folderStart).map((s,i)=>item(s,i+folderStart)).join("")+'</optgroup>':"")+
      (missingFolder?'<option value="unavailable">'+tr("文件夹不可用，请重选","Folder unavailable; choose again")+'</option>':"");
    if(html!==latest){select.innerHTML=html;latest=html}
    select.value=missingFolder?"unavailable":selected<0?"":String(selected);
    if(!missingFolder)picked=options[selected];
    select.setAttribute("aria-label",tr("选择专注归属","Choose focus assignment"));
    text("focusHeading",tr("番茄专注","Focus timer"));el("focusClose").setAttribute("aria-label",tr("关闭","Close"));
    const historyTitle=history.querySelector("summary")!;
    historyTitle.textContent=tr("近 7 天专注记录","Focus records · last 7 days");
    text("focusNote",tr("北京时间。只计专注，不含暂停和休息；不自动勾选事项或分段。","Beijing time. Excludes pauses and breaks. Tasks and segments stay unchecked."));
    setup.refresh();lastStats="";lastMode="";
  }
  select.onchange=()=>{picked=select.value===""?undefined:options[Number(select.value)];lastMode="";render()};
  function statistics(now:number){
    const end=bjDay(now);
    const {stats:values}=activeSpans(projectCorrections(head?[...archives,head]:archives,corrections),now,end);
    const curr=values.find(s=>s.day===selectedDay)??values[6];
    const maximum=Math.max(...values.map(x=>x.ms),60_000);
    const date=(d:string)=>d===end?tr("今日","Today"):d.slice(5).replace("-","/");
    text("focusDay",date(curr.day)+tr("专注"," focus"));
    text("focusTotal",unread?"—":duration(curr.ms));
    text("focusCount",unread?"":tr("完整番茄 ","Full rounds ")+curr.full+(curr.rawFull!==curr.full?" / "+curr.rawFull+tr(" 原始"," raw"):""));
    const flags=[unavailable?tr("有 "+unavailable+" 条历史未能核对，以下为已读记录。","Some archive records are unavailable."):"",
      curr.conflictMs?tr("有 "+duration(curr.conflictMs)+" 归属待核对。","Attribution pending for ")+duration(curr.conflictMs):""].filter(Boolean).join(" ");
    el("focusIntegrity").hidden=!flags;text("focusIntegrity",flags);
    el("focusChart").hidden=unread;
    if(unread){text("focusList",tr("还没读到完整记录，请重新打开核对。","History unavailable. Reopen to check."));return}
    if(!el("focusChart").childElementCount){
      el("focusChart").innerHTML=values.map(()=>'<button type="button"><small></small><i><b></b></i><span></span></button>').join("");
    }
    values.forEach((s,i)=>{
      const b=el("focusChart").children[i] as HTMLButtonElement;
      b.dataset.day=s.day;b.setAttribute("aria-pressed",String(curr===s));
      b.title=s.day+" · "+duration(s.ms);
      b.setAttribute("aria-label",b.title);
      b.querySelector("small")!.textContent=s.ms?s.ms>=60000?Math.floor(s.ms/60000)+tr("分","m"):tr("<1分","<1m"):"–";
      b.querySelector("b")!.style.height=s.ms?Math.max(7,s.ms/maximum*100)+"%":"0";
      b.querySelector("span")!.textContent=date(s.day);
    });
    const ordered=[...curr.tasks].sort((a,b)=>b[1]-a[1]);
    const html=ordered.length?ordered.map(([id,ms])=>'<div class="focusRow"><span title="'+esc(name(id))+'">'+esc(name(id))+'</span><strong>'+duration(ms)+'</strong></div>').join(""):
      '<div class="focusEmpty">'+tr("这天还没有专注记录","No focus time for this day")+'</div>';
    if(lastStats!==html){el("focusList").innerHTML=html;lastStats=html}
  }
  el("focusChart").onclick=e=>{
    const d=(e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.day;
    if(d){selectedDay=d===bjDay(clock().at)?"":d;statistics(clock().at)}
  };
  function render(){
    const {at:now,backwards}=clock(), state=head?view(head,now):undefined, mode=state?.mode??"idle";
    const clockError=backwards||state?.clockError;
    if(ready&&!busy&&!opening&&!document.hidden&&head&&!head.closed&&state?.done&&!clockError&&sealAttempt!==head.rev){
      sealAttempt=head.rev;void perform("seal",alarm.beforeSeal(head,now));return;
    }
    const timing=!!state&&(!state.done||mode==="rest");
    const extension=!!head&&!!state&&canExtend(head,state);
    const up=mode!=="rest"&&(timing?!!state?.stopwatch:setup.value()===0);
    const displayMs=mode==="rest"?state!.rest:timing?(up?state!.elapsed:state!.remaining):
      extension?0:setup.value()??0;
    const fraction=mode==="rest"?1-state!.rest/(restMins(head)*60000):up?0:
      timing?1-state!.remaining/(state!.limit||FOCUS):extension?1:0;
    const repeatable=!!head&&options.some(item=>identity(item)===identity(head));
    const switchable=(mode==="running"||mode==="paused")&&source().open.some(t=>t.id!==head?.taskId);
    if(ready&&!busy&&!opening)alarm.watch(clockError?undefined:head,now);
    const status=mode==="paused"?tr("暂停中","Paused"):mode==="running"?tr("专注中","Focusing"):mode==="rest"?tr("休息中","On a break"):tr("专注","Focus");
    for(const entry of entries){
      const value=timing?digit(displayMs,up):extension?tr("已到点","Time up"):status;
      const span=entry.lastElementChild!;
      if(span.textContent!==value)span.textContent=value;
      entry.title=status+(timing||extension?" "+value:"");entry.setAttribute("aria-label",entry.title);
      entry.dataset.mode=mode;
    }
    badge.paint();rail.paint();el("board").dataset.focusActive=rail.visible()?"yes":"no";el("board").dataset.focusModal=panel.open?"yes":"no";if(!panel.open)return;
    const today=bjDay(now);
    if(today!==lastDate){lastDate=today;selectedDay=""}
    const waiting=busy||!ready;
    const suggestion=adaptive29&&mode==="finished"&&head&&!head.restUntil?suggestBreak(effectiveMs(head,projectCorrections([...archives,head],corrections))):undefined;
    const stamp=[mode,waiting,ready,head?.rev,identity(picked),head?roundName(head):"",picked?.folderId?knownFolders.has(picked.folderId):"",clockError,extension,repeatable,switchable,setup.value(),suggestion].join("|");
    if(lastMode!==stamp){
      lastMode=stamp;
      const disabled=waiting||clockError;
      select.hidden=timing;select.disabled=waiting;
      el("focusTimerOptions").hidden=timing;
      el("focusSubject").hidden=!timing;
      if(head&&timing)text("focusSubject",roundName(head)+(head.stage?" · "+slot(head):""));
      const finished=head&&state?.done?(head.restUntil?tr("休息结束","Break over"):
        state.atLimit?tr("已到点 · 已记录 ","Time up · Recorded ")+duration(state.elapsed):
        tr("本轮已记录 ","Recorded ")+duration(state.elapsed)):"";
      text("focusMode",clockError?tr("时钟回退；已确认时间不扣减，校准后继续","Clock moved backwards. Check it before continuing."):timing?(up?status+tr(" · 正计时"," · Count up"):status)+(head?.cycle&&head.cycle.rounds>1?" · "+head.cycle.step+" / "+head.cycle.rounds:""):finished||tr("准备专注","Ready"));
      const btn=(id:string,label:string,off=false)=>'<button type="button" data-focus-act="'+id+'" '+(disabled||off?"disabled":"")+'>'+label+'</button>';
      const actions=mode==="rest"?btn("skip",tr("结束休息","End break")):
        timing?btn(mode==="running"?"pause":"continue",mode==="running"?tr("暂停","Pause"):tr("继续","Resume"))+btn("finish",tr("提前结束","Finish now"))+
          (switchable?btn("switch297",tr("切换事项","Switch task")):""):
        (hasNext(head,now)?btn("nextRound",tr("下一轮","Next round")):"")+
        (extension?btn("extend",tr("加 5 分钟","Add 5 minutes")):"")+
        btn("start",tr("开始专注","Start focus"),!picked||!!picked.folderId&&!knownFolders.has(picked.folderId)||setup.value()===undefined)+
        (head&&!head.restUntil?btn("rest",tr("休息 "+restMins(head)+" 分钟","Break "+restMins(head)+" min")):"")+
        (suggestion!==undefined&&suggestion!==restMins(head)?btn("rest:"+suggestion,tr("建议休息 "+suggestion+" 分钟","Suggested break "+suggestion+" min")):"")+
        (mode==="finished"&&repeatable?btn("restart",tr("再来一轮","Start another round"),setup.value()===undefined):"");
      const current=(document.activeElement as HTMLElement|null)?.closest("#focusButtons");
      el("focusButtons").innerHTML=ready?actions:'<button type="button" data-focus-act="read">'+tr("重新核对","Check again")+'</button>';
      if(current&&!waiting)el("focusButtons").querySelector("button:enabled")?.scrollIntoView({block:"nearest"});
      el("focusBox").dataset.mode=mode;
    }
    text("focusDigits",ready?digit(displayMs,up):"--:--");
    el("focusBox").dataset.stopwatch=up?"yes":"no";
    el("focusFill").style.width=(100*fraction)+"%";
    research.paint();outcome.paint();if(history.open)statistics(now);
  }
  async function sync(headOnly=false){
    if(busy)return;
    const n=++serial;
    try{
      const current=await readHead();
      if(n!==serial||busy)return;
      const changed=head?.rev!==current?.rev||!ready;
      head=current;ready=true;
      if(!headOnly||changed){
        if(!panel.open)labels=new Map(source().tasks.map(t=>[t.id,t.title]));
        const board=new Board(await nt.data());if(n!==serial||busy)return;
        knownFolders=focusFolderChoices(board);ownerNames=focusOwnerNames(board,new Map(source().tasks.map(t=>[t.id,t.title])),tr);
      }
      if(panel.open&&(!headOnly||changed)){
        if(!picked&&head&&changed)picked=head;
        choices();research.paint();research.check();
        if(history.open)try{
          const [list,book,overlay]=await Promise.all([checkedHistory(bjDay(clock().at-6*DAY),head),readManual().catch(()=>undefined),readExclusions().catch(()=>undefined)]);
          if(n!==serial||busy)return;
          const scoped=overlay?applyExclusions(list.records,overlay,head):undefined;
          const rows=[...(scoped?.records??list.records),...(book?.rounds??[])];
          const book28=await readCorrections(head?[...rows,head]:rows);if(n!==serial||busy)return;
          corrections=book28;archives=rows;unavailable=book28.partial+(scoped?.unavailable??1)+list.unavailable+(book?book.unavailable+book.conflicts:1);unread=false;
        }catch{if(n!==serial||busy)return;unread=true}
      }
    }catch{
      if(n!==serial)return;
      ready=false;unread=true;knownFolders=new Map();ownerNames=new Map();
      warning(tr("未读到计时状态，先重新核对。","Timer unavailable. Check again."));
    }
    render();void badge.refresh();
  }
  async function perform(action:Action|Start,ticket?:EndTicket){
    if(busy||!ready)return;
    const {at:now,backwards}=clock();
    if(backwards){warning(tr("时钟回退，请先校准。","Device clock moved backwards. Check it."));return}
    busy=true;serial++;if(action!=="seal")warning();render();
    let msg="";
    try{
      if(action==="extend"&&head&&!await canReopen29(head)){warning(tr("这轮已有额外补记。先从日志撤销该笔补记。","Undo extra focus in the journal before extending."));return}
      if(typeof action==="object"&&action.folderId&&!focusFolderPath(new Board(await nt.data()),action.folderId)){
        warning(tr("该文件夹不可用，未开始。请重新选择。","Folder unavailable. No timer started; choose again."));return;
      }
      const result=await submit(head,action,now);
      head=result;
      if(action==="seal")alarm.sealed(ticket,result,clock().at);else void alarm.schedule(result);
    if(action==="extend")void nt.storage.set("flow24:pause:"+result.id+":"+(result.runs.length-1),99).catch(()=>{});
      if(typeof action==="object"){picked=action;selectedDay="";await setup.commit()}
    }catch(e){
      msg=e instanceof ArchiveClosedForExtension?tr("这一轮已经归档，不能延长。可以再来一轮。","This round is archived. Start another round rather than extending it."):
        e instanceof ArchiveConflict?tr("同一轮的归档内容不一致；两份记录均已保留。","Archive differs for this session. Both records were kept."):
        e instanceof FocusConflict?tr("计时状态已变化，已重新读取，请核对。","Timer changed. Check the latest state."):
        e instanceof ClockChanged?tr("系统时间回退，请先校准。","Device clock moved backwards. Check it."):
        tr("未确认保存，请核对当前状态后再操作。未自动重试。","Save unconfirmed. Check the timer first. No automatic retry.");
    }finally{busy=false}
    await sync();
    if(msg&&ready)warning(msg);
  }
  async function switchFromBoard297(explicit?:Target){
    const old=head;if(!old||!ready||busy||askingSwitch297)return;
    const at=view(old,clock().at);
    if(at.mode!=="running"&&at.mode!=="paused")return;
    const choices=(explicit?[explicit]:source().open.map(t=>({taskId:t.id} as Target)))
      .filter(target=>target.taskId!==old.taskId&&source().open.some(t=>t.id===target.taskId))
      .flatMap(target=>{
        const request=startRequest(target);if(!request)return [];
        return [{request,label:name(target.taskId)+(target.stage?" · "+slot(target):"")}];
      });
    askingSwitch297=true;
    try{
      const request=await askSwitch297(tr,roundName(old),choices);
      if(!request||busy||!ready)return;
      busy=true;serial++;render();
      let reply:Awaited<ReturnType<typeof switchFocus297>>;
      try{
        reply=await switchFocus297(old,request,()=>clock().at,async()=>{
          if(clock().backwards)return false;
          if(!(await nt.data()).tasks.some(t=>t.id===request.taskId&&t.done_at===null&&!t.dropped&&t.status!=="done"))return false;
          return !request.stage||source().stages(request.taskId).some(s=>identity(targetOf(request.taskId,s))===identity(request));
        },closed=>{head=closed;void alarm.schedule(closed)});
        if(reply.kind==="started"&&reply.round){
          head=reply.round;picked=request;selectedDay="";soundOn();void alarm.schedule(head);await setup.commit();
        }
      }finally{busy=false}
      await sync();warning(switchMessage297(reply.kind,tr));
    }finally{askingSwitch297=false}
  }
  async function open(target?:Target,limitMinutes?:number){
    if(panel.open||busy||opening)return;
    clearTimeout(defer);opening=true;history.open=false;
    picked=target??head;selectedDay="";warning();choices();
    unread=true;ready=false;panel.showModal();panel.scrollTop=0;render();
    try{await setup.sync();await sync()}finally{opening=false}
    if(!target||!panel.open||!ready)return;
    if(head&&view(head,clock().at).mode!=="finished"){
      const active=head;const mode=view(active,clock().at).mode;picked=active;
      if((mode==="running"||mode==="paused")&&active.taskId!==target.taskId){void switchFromBoard297(target);return}
      warning(tr("当前这轮仍在进行。","The current round is still active."));render();return;
    }
    if(identity(picked)!==identity(target)){warning(tr("分段有变动，请再次选择。","Segment changed. Please choose again."));return}
    const request=startRequest(target);
    if(limitMinutes&&(!source().open.some(t=>t.id===target.taskId&&t.status==="ready")||!(await nt.data()).tasks.some(t=>t.id===target.taskId&&t.status==="ready"))){warning("任务已变化，未启动。");return}
    if(request)await perform(limitMinutes?{...target,limit:limitMinutes*60000}:request);
  }
  el("focusButtons").onclick=e=>{
    const action=(e.target as HTMLElement).closest<HTMLElement>("[data-focus-act]")?.dataset.focusAct;
    if(!action||busy||opening)return;
    if(action==="switch297"){void switchFromBoard297();return}
    if(action==="read"){warning();sealAttempt="";void sync();return}
    if(action==="nextRound"){
      const h=head;
      if(h&&hasNext(h,clock().at)&&(h.taskId==="free"||source().open.some(t=>t.id===h.taskId))){soundOn();void perform(following(h))}
      else warning(tr("请先核对原事项与计时状态。","Check the task and timer first."));
      return;
    }
    if(["start","continue","rest","extend","restart"].includes(action))soundOn();
    if(action==="start"||action==="restart"){
      const target=action==="restart"?head&&options.find(item=>identity(item)===identity(head)):picked;
      if(target){const request=startRequest(target);if(request)void perform(request)}
    }else void perform(action as Action);
  };
  let defer:number|undefined;
  function refresh(){
    if(document.hidden||busy||opening)return;
    clearTimeout(defer);defer=window.setTimeout(()=>void sync(),120);
  }
  nt.on("data",refresh);nt.on("context",refresh);
  document.addEventListener("visibilitychange",refresh);
  window.addEventListener("focus",refresh);
  window.setInterval(()=>{if(!document.hidden&&!busy&&!opening)void sync(true)},7000);
  window.setInterval(()=>{if(!document.hidden&&(panel.open||head&&!head.closed||head?.restUntil))render()},1000);
  void setup.sync();
  void sync();
  return {paintRail:()=>rail.paint(),begin:(taskId:string,n?:number)=>{soundOn();return open({taskId},n)},get open(){return panel.open},start:(id:string,s:Stage)=>{soundOn();void open(targetOf(id,s))}};
}
