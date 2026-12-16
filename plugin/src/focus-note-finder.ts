import "./focus-note-search.css";
import {readCaptureTriage,readRoundLater295,recordCaptureTriage,type TriageRow} from "./focus-triage";
import {inspectCaptureTask,promoteCaptureTask} from "./focus-capture-task";
import {DAY,bjDay,checkedHistory,midnight,readHead,folderFocusKey,type Round} from "./focus";
import {Board} from "./data";
import {focusOwnerNames} from "./focus-folders";
import {captureKindLabel,getResume,validResumeTask} from "./focus-notes";
import {promoteCapture,searchCaptures} from "./focus-note-search";

type Tr=(zh:string,en:string)=>string;
type Row=Parameters<typeof promoteCapture>[0];
type Result=Awaited<ReturnType<typeof searchCaptures>>;
type Context={taskId?:string;day?:string;pending?:boolean;round?:Round};type TriageAction=Parameters<typeof recordCaptureTriage>[1];
const mk=<K extends keyof HTMLElementTagNameMap>(tag:K,cl?:string)=>{const e=document.createElement(tag);if(cl)e.className=cl;return e};
const btn=(label:string)=>{const b=mk("button");b.type="button";b.textContent=label;return b};
const set=(e:HTMLElement,text:string)=>{if(e.textContent!==text)e.textContent=text};
const stamp=(at:number)=>new Date(at+8*3600_000).toISOString().slice(0,16).replace("T"," ");

export function installCaptureSearch(tr:Tr,onChanged:()=>void){
  const dialog=mk("dialog","captureFinder");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","captureFinderTitle");
  const header=mk("div","captureHeader"),h2=mk("h2"),close=btn("×");h2.id="captureFinderTitle";h2.tabIndex=-1;header.append(h2,close);
  const tabs=mk("div","captureTabs"),pendingTab=btn(""),allTab=btn("");
  const filterJump=btn(""),exitRound=btn("");filterJump.className="captureFilterJump295";exitRound.className="captureExit295";exitRound.hidden=true;
  tabs.setAttribute("role","group");tabs.append(pendingTab,allTab,filterJump,exitRound);
  const queryLabel=mk("label","captureField"),queryCaption=mk("span"), query=mk("input"),go=btn("");
  query.type="search";query.maxLength=80;query.autocomplete="off";query.enterKeyHint="search";queryLabel.append(queryCaption,query);
  const queryRow=mk("div","captureQuery");queryRow.append(queryLabel,go);
  const limits=mk("div","captureLimits"),scopeLabel=mk("label","captureField"),scopeCaption=mk("span"),scope=mk("select"),
    periodLabel=mk("label","captureField"),periodCaption=mk("span"),period=mk("select");
  scopeLabel.append(scopeCaption,scope);periodLabel.append(periodCaption,period);limits.append(scopeLabel,periodLabel);
  const filters=mk("details","captureFilters295"),filterHead=mk("summary"),clearFilter=btn("");
  filters.id="captureFilters295";filterJump.setAttribute("aria-controls",filters.id);
  filters.append(filterHead,queryRow,limits,clearFilter);
  const range=mk("p","captureRange"),notice=mk("p","captureStatus"), list=mk("ol","captureResults");
  notice.setAttribute("role","status");
  const confirm=mk("div","captureConfirm"), prompt=mk("strong"), previous=mk("div"), replacement=mk("div"), cancel=btn(""),yes=btn("");
  confirm.hidden=true;const actions=mk("div","captureActions");actions.append(cancel,yes);confirm.append(prompt,previous,replacement,actions);
  const taskBox=mk("div","captureConfirm captureTaskConfirm"),taskTitle=mk("strong"),taskWhere=mk("p"),taskPreview=mk("p"),
    taskButtons=mk("div","captureActions"),taskBack=btn(""),taskAck=btn(""),taskOpen=btn("");
  taskBox.hidden=true;taskOpen.hidden=true;taskButtons.append(taskBack,taskAck,taskOpen);taskBox.append(taskTitle,taskWhere,taskPreview,taskButtons);
  dialog.append(header,tabs,range,notice,confirm,taskBox,list,filters);document.body.append(dialog);
  let to="",taskTitles=new Map<string,string>(),noteOwners=new Map<string,string>(), seq=0,busy=false,write=false,readFailed=false,waitReceipt:{row:Row;prior:string|null}|undefined;
  let picked:{row:Row;prior:string|null;button:HTMLButtonElement}|undefined, activeTrigger:HTMLElement|null=null;
  let onlyPending=false,seen=new Map<string,TriageRow>(),triagePartial=false,lastSearch:Result|undefined;
  let roundScope:Round|undefined;
  const remembered={query:"",task:"",period:"7",to:"",pending:false};
  const remember=()=>{if(!roundScope){remembered.query=query.value;remembered.task=scope.value;remembered.period=period.value||"7";remembered.to=to;remembered.pending=onlyPending}};
  const filterActive=()=>!!query.value.trim()||!!scope.value||period.value!=="7";
  function scopeCaption295(){
    if(roundScope){set(range,tr("本轮开始 ","Round started ")+stamp(roundScope.runs[0])+tr(" · 只看这轮的晚点处理"," · Only this round’s notes for later"));return}
    const base=tr("近 ","Last ")+(period.value||"7")+tr(" 天"," days")+" · "+(scope.selectedOptions[0]?.textContent??"");
    const text=query.value.trim();
    set(range,base+tr(" · 截至 "," through ")+to+(text?tr(" · 搜索："," · Search: ")+text:""));
    clearFilter.hidden=!filterActive();
  }
  function applyFilters295(){
    if(roundScope||write)return;
    filters.open=false;dialog.scrollTop=0;h2.focus({preventScroll:true});void run();
  }
  filters.ontoggle=()=>{filterJump.setAttribute("aria-expanded",String(filters.open))};
  filterJump.onclick=()=>{
    if(roundScope)return;
    filters.open=true;filterHead.scrollIntoView({block:"nearest"});query.focus({preventScroll:true});
  };
  clearFilter.onclick=()=>{if(!roundScope&&!busy&&!write){query.value="";scope.value="";period.value="7";applyFilters295()}};
  const clearConfirm=()=>{confirm.hidden=true;picked=undefined;dialog.insertBefore(confirm,list)};
  function labelView(){
    set(h2,roundScope?tr("本轮晚点处理","For later this round"):onlyPending?tr("待处理随手记","Notes to review"):tr("随手记","Focus notes"));
    filterJump.hidden=filters.hidden=!!roundScope;
    exitRound.hidden=!roundScope;set(exitRound,tr("退出本轮","Exit round"));
    set(filterJump,tr("筛选","Filters"));set(filterHead,tr("筛选与搜索","Filters and search"));
    set(clearFilter,tr("清除筛选","Clear filters"));
    set(pendingTab,tr("待处理","To review"));set(allTab,tr("全部记录","All notes"));
    pendingTab.setAttribute("aria-pressed",String(onlyPending));allTab.setAttribute("aria-pressed",String(!onlyPending));
  }
  async function mark(row:Row,action:TriageAction){
    const before=seen.get(row.id);
    if(!before||before.state==="running"||before.state==="unavailable")return false;
    try{return (await recordCaptureTriage(row,action,before.tip)).kind==="saved"}
    catch{return false}
  }
  async function statusThenRefresh(message:string){
    write=false;wait();await run();if(dialog.open){set(notice,message);notice.setAttribute("tabindex","-1");notice.focus({preventScroll:true})}
    onChanged();
  }
  async function file(row:Row,reopen=false){
    if(write||busy)return;
    write=true;wait();
    const ok=await mark(row,{kind:reopen?"reopen":"filed"});
    await statusThenRefresh(ok?reopen?tr("已移回待处理。原生事项和接续提示不变。","Back in To review. Native tasks and hints are unchanged."):
      tr("已仅留档，原记录仍在全部记录里。","Filed. The original note is still listed under All notes."):
      tr("处置未确认，保留在原处，请核对。","Review status unconfirmed. Check before repeating."));
  }
  const labels=()=>{
    labelView();close.setAttribute("aria-label",tr("关闭","Close"));
    set(queryCaption,tr("搜索随手记正文","Search idea text"));query.placeholder=tr("例如：耗散性、Lemma 2.3","e.g. dissipativity, Lemma 2.3");set(go,tr("查找","Find"));
    set(scopeCaption,tr("关联事项","Task"));set(periodCaption,tr("往前查看","Look back"));set(cancel,tr("取消","Cancel"));set(yes,tr("替换提示","Replace hint"));set(taskBack,tr("关闭","Close"));set(taskAck,tr("确认创建待办","Confirm creating the task"));set(taskOpen,tr("打开事项","Open task"));
    period.replaceChildren(new Option(tr("近 7 天","7 days"),"7"),new Option(tr("近 30 天","30 days"),"30"));
    period.value=remembered.period;
  };
  function populate(want:string){
    const count=new Map<string,number>();for(const t of taskTitles.values())count.set(t,(count.get(t)??0)+1);
    scope.replaceChildren(new Option(tr("全部可见与自由专注","All visible and unlinked"),""),new Option(tr("仅自由专注","Unlinked only"),"free"),
      ...[...taskTitles].map(([k,n])=>new Option(n+(count.get(n)!>1?" · "+k.slice(-6):""),k)));
    if(want&&want!=="free"&&!taskTitles.has(want))scope.append(new Option(tr("原筛选事项不可见","Selected task unavailable"),want));
    scope.value=want;
  }

  let draftTask:{row:Row;folderId:string;button:HTMLButtonElement}|undefined,openTaskId="";
  const deny=(kind:string)=>kind==="active"?tr("这条记录所在的专注还没结束。先把它留在这里，结束后再转。","This note is from an active round. Leave it here; create the task after that round ends."):
    kind==="noInbox"?tr("没有找到唯一可写的私人收集箱，未创建事项。","No unique writable private Inbox found; nothing created."):
    kind==="pending"?tr("状态仍待核对，请从 NextTodo 原收集箱确认。不会重复创建。","Still unconfirmed. Check your original NextTodo Inbox; no automatic duplicate submission."):
    kind==="stale"?tr("原记录、收集箱或事项状态已变化，未重新创建。","The note, Inbox or task changed. Nothing was recreated."):
    kind==="invalid"?tr("这条随手记无法安全地关联到一个新事项，未创建。","This note cannot safely be linked to a new native task; nothing created."):
      tr("暂时无法核对事项，未确认创建。","The task could not be verified.");
  function resetTaskBox(){dialog.insertBefore(taskBox,list);
    taskBox.hidden=true;taskOpen.hidden=true;taskAck.hidden=false;draftTask=undefined;openTaskId="";
  }
  async function checkTask(row:Row,button:HTMLButtonElement){
    if(write)return;
    write=true;wait();clearConfirm();resetTaskBox();
    try{
      const reply=await inspectCaptureTask(row);
      if(!dialog.open)return;
      if(reply.kind==="ready"&&reply.folderId){
        draftTask={row,folderId:reply.folderId,button};button.closest("li")?.append(taskBox);
        taskBox.hidden=false;set(taskTitle,tr("把这条随手记转为待办？","Create a NextTodo task from this note?"));
        set(taskWhere,tr("收集箱：","Inbox: ")+(reply.folderName??tr("私人收集箱","Private Inbox")));
        const title=reply.title??row.text;set(taskPreview,title===row.text?"":title);taskAck.focus({preventScroll:true});taskBox.scrollIntoView({block:"nearest"});
      }else if(reply.kind==="present"&&reply.taskId){
        openTaskId=reply.taskId;button.closest("li")?.append(taskBox);taskBox.hidden=false;taskOpen.hidden=false;taskAck.hidden=true;
        set(taskTitle,tr("这条随手记已有待办","A task already exists for this note"));set(taskWhere,tr("不会再建一份。","No duplicate will be made."));set(taskPreview,"");
        taskOpen.focus({preventScroll:true});
        if(onlyPending){
          const ok=await mark(row,{kind:"linked",taskId:reply.taskId});
          if(ok){await statusThenRefresh(tr("已核对这条记录原有的待办，没有重复建。","Verified the original task; no duplicate was created."));return}
        }
      }else set(notice,deny(reply.kind));
    }catch{set(notice,deny("unavailable"))}
    finally{write=false;wait()}
  }
  taskAck.onclick=async()=>{
    if(write||!draftTask)return;
    const planned=draftTask;write=true;wait();
    try{
      const reply=await promoteCaptureTask(planned.row,planned.folderId);
      if(reply.kind==="present"&&reply.taskId){
        openTaskId=reply.taskId;draftTask=undefined;
        taskOpen.hidden=false;taskAck.hidden=true;
        set(taskTitle,tr("已在 NextTodo 收集箱核对到待办","Task verified in the NextTodo Inbox"));
        set(taskWhere,tr("未设置时间或提醒，原随手记保留。","No date or reminder. Original note kept."));
        taskOpen.focus({preventScroll:true});
        planned.button.textContent=tr("查看已建待办","View created task");
        const ok=await mark(planned.row,{kind:"linked",taskId:reply.taskId});
        await statusThenRefresh(ok?tr("已转待办，原随手记保留。","Task created and verified. Original note kept."):
          tr("已创建待办；处置记录尚未确认，暂留待处理，勿重复创建。","Task verified; review status unconfirmed. Do not create it again."));
      }else{
        resetTaskBox();set(notice,deny(reply.kind));planned.button.focus({preventScroll:true});
      }
    }catch{resetTaskBox();set(notice,deny("unavailable"))}
    finally{write=false;wait()}
  };
  taskBack.onclick=()=>{const src=draftTask?.button;resetTaskBox();src?.focus({preventScroll:true})};
  taskOpen.onclick=()=>{
    if(!openTaskId||write)return;
    void nt.ui.open(openTaskId).then(()=>dialog.close()).catch(()=>set(notice,tr("没能打开原事项，请到收集箱查看。","Could not open the task. Check the Inbox.")));
  };

  function wait(){
    go.disabled=busy||write;
    scope.disabled=busy||write;period.disabled=busy||write;
    pendingTab.disabled=allTab.disabled=exitRound.disabled=write;for(const b of list.querySelectorAll<HTMLButtonElement>("button"))b.disabled=write||!!waitReceipt;taskBack.disabled=taskAck.disabled=taskOpen.disabled=write;
    cancel.disabled=yes.disabled=write;
  }
  async function checkReceipt(){
    if(!waitReceipt||write)return;
    const pending=waitReceipt;write=true;wait();
    try{
      const r=await getResume(pending.row.taskId);
      if(r.conflict||r.unavailable){set(notice,tr("提示尚未核对；没有重复写入。","The hint still could not be verified; nothing was written again."));return}
      waitReceipt=undefined;
      set(notice,r.row?.text===pending.row.text?tr("已核对提示文字，原灵感仍保留。","Verified the hint text. The original idea was kept."):
        tr("当前提示不同；复核后才能重新操作。","The current hint differs. Check it before trying again."));
      onChanged();
    }catch{set(notice,tr("暂时无法核对。","Check unavailable."))}finally{write=false;wait()}
  }
  async function promote(row:Row,prior:string|null,allowReplace:boolean,source:HTMLButtonElement){
    if(write||waitReceipt)return;
    write=true;wait();const result=await promoteCapture(row,{prior,allowReplace}).catch(()=>({kind:"unavailable" as const}));
    clearConfirm();
    if(result.kind==="saved"){
      const ok=result.row?.id?await mark(row,{kind:"hint",resumeId:result.row.id}):false;
      await statusThenRefresh(ok?tr("已设为下次提示，原随手记保留。","Continuation hint saved; original note kept."):
        tr("已设为下次提示；处置未核定，原随手记保留。","Hint saved. Review status not confirmed; original note kept."));return;
    }
    write=false;
    if(result.kind==="unconfirmed"){
      set(notice,tr("尚未确认提示保存。点「核对提示」；不会自动重试。","The hint save is unconfirmed. Check before retrying."));
      waitReceipt={row,prior};const review=btn(tr("核对提示","Check hint"));review.className="captureCheck";review.onclick=()=>void checkReceipt().then(()=>{if(!waitReceipt)review.remove()});notice.after(review);review.focus({preventScroll:true});
    }else set(notice,result.kind==="stale"||result.kind==="confirm"?tr("提示或灵感已有变动，请重新核对。未覆盖。","The hint or idea changed. Check before replacing; nothing overwritten."):
      tr("任务或原灵感无法核对，未设置提示。","Could not verify the task or idea; no hint was set."));
    wait();if(result.kind!=="unconfirmed")source.focus({preventScroll:true});
  }
  async function select(row:Row,source:HTMLButtonElement){
    if(write||waitReceipt||row.taskId==="free")return;
    write=true;wait();clearConfirm();resetTaskBox();
    try{
      const r=await getResume(row.taskId);
      if(r.unavailable||r.conflict){
        set(notice,tr("原提示暂未读到或存在冲突，没有覆盖。","Previous hint unavailable or in conflict; nothing overwritten."));return;
      }
      const prior=r.row?.id??null;
      if(r.row?.text&&r.row.text!==row.text){
        picked={row,prior,button:source};source.closest("li")?.append(confirm);confirm.hidden=false;
        set(prompt,tr("替换这项任务现有的下次提示？","Replace this task's current continuation hint?"));
        set(previous,tr("原提示：","Current: ")+r.row.text);set(replacement,tr("新提示：","New: ")+row.text);
        yes.focus({preventScroll:true});confirm.scrollIntoView({block:"nearest"});return;
      }
      write=false;await promote(row,prior,false,source);
    }catch{set(notice,tr("暂时无法读取原提示。","Could not verify the current hint."))}
    finally{write=false;wait()}
  }
  function searchResult(r:Result|undefined){
    list.replaceChildren();
    if(!r||r.kind!=="ok"){
      set(notice,r?.kind==="invalid"?tr("查找条件不符合范围。","Invalid search scope."):tr("暂时无法读取灵感。","Could not read ideas."));return;
    }
    const chosen=onlyPending?r.rows.filter(row=>{
      const s=seen.get(row.id)?.state;return s==="pending"||s==="unavailable"||!s;
    }):r.rows;
    for(const row of chosen){
      const li=mk("li"),meta=mk("small"),line=mk("p");li.dataset.capture=row.id;
      set(meta,stamp(row.at)+" · "+(row.folderId?noteOwners.get(folderFocusKey(row.folderId))??tr("文件夹不可用","Folder unavailable"):row.taskId==="free"?tr("自由专注 · 未关联","Free focus · unlinked"):taskTitles.get(row.taskId)??tr("事项不可见","Unavailable task")));
      const verdict=seen.get(row.id);
      const known=verdict?.state==="handled",pending=verdict?.state==="pending",active=verdict?.state==="running";
      const status=mk("span","captureDisposition");
      set(status,known?verdict.kind==="filed"?tr("仅留档","Filed"):verdict.kind==="linked"?tr("已转待办","Task created"):tr("已设下次提示","Next hint set"):
        pending?tr("待处理","To review"):active?tr("本轮尚未结束","Round unfinished"):tr("待核对","Needs verification"));
      li.dataset.disposition=verdict?.state??"unavailable";li.dataset.dispositionKind=verdict?.kind??"";li.dataset.captureKind=row.kind??"unknown";
      set(line,row.text);
      const info=mk("div","captureMeta"),commands=mk("div","captureRowActions"),kind=mk("span","captureKind294");
      set(kind,captureKindLabel(row.kind,tr));info.append(meta,kind,status);li.append(line,info);
      if(known){
        if(verdict.linkedTask){
          const go=btn(tr("打开事项","Open task"));go.onclick=async()=>{
            try{const d=await nt.data();if(!d.tasks.some(t=>t.id===verdict.linkedTask)){set(notice,tr("原事项不可见；不会重新建。","Original task unavailable; no duplicate created."));return}
              await nt.ui.open(verdict.linkedTask!);dialog.close()}
            catch{set(notice,tr("未能打开原事项。","Could not open the original task."))}
          };commands.append(go);
        }
        const undo=btn(tr("移回待处理","Review again"));undo.onclick=()=>void file(row,true);commands.append(undo);
      }
      if((pending||active)&&validResumeTask(row.taskId)&&taskTitles.has(row.taskId)){
        const b=btn(tr("设为下次提示","Use as next hint"));b.className="capturePromote";b.onclick=()=>void select(row,b);commands.append(b);
      }
      if(pending){
        const create=btn(tr("转待办","Create task"));create.className="capturePromote captureTask";create.onclick=()=>void checkTask(row,create);if(row.kind==="progress")commands.append(create);else commands.prepend(create);
        const archive=btn(tr("仅留档","File only"));archive.onclick=()=>void file(row);commands.append(archive);
      }
      if(commands.childElementCount)li.append(commands);
      list.append(li);
    }
    let message=chosen.length?tr("显示 ","Showing ")+chosen.length+tr(" 条随手记"," notes"):
      roundScope?onlyPending?tr("这轮没有待处理的晚点记录。","No notes for later remain in this round."):
      tr("这轮没有晚点处理记录。","No notes for later in this round."):
      filterActive()?tr("当前筛选没有匹配记录。可在「筛选」里修改或清除条件。","Nothing matches these filters. Adjust or clear them under Filters."):
      onlyPending?tr("这个范围内没有待处理的随手记。","No notes to review in this window."):
      tr("这个范围内还没有随手记。","No focus notes in this window.");
    if(r.more||r.truncated)message+=tr(" · 结果较多，请缩小范围。"," · Narrow your search for other results.");
    if(readFailed||r.unavailable||triagePartial)message+=tr(" · 有记录未核对，未显示。"," · Some records could not be verified and are not shown.");
    set(notice,message);
  }
  async function run(){
    if(!dialog.open||write)return;
    const t=++seq,round=roundScope;
    remember();scopeCaption295();
    const from=bjDay(midnight(to)-(Number(period.value||"7")-1)*DAY),capturedScope=scope.value,capturedQuery=query.value.trim();
    clearConfirm();resetTaskBox();list.replaceChildren();busy=true;wait();set(notice,tr("正在查找…","Looking up ideas…"));
    try{
      if(round){
        const [scoped,data]=await Promise.all([readRoundLater295(round),nt.data()]);
        if(t!==seq||!dialog.open)return;
        if(!scoped){readFailed=true;lastSearch=undefined;set(notice,tr("未能核对这轮的记录。可退出本轮，从原列表查看。","Could not verify this round. Exit round to use the regular list."));return}
        taskTitles=new Map(data.tasks.map(x=>[x.id,x.title]));noteOwners=focusOwnerNames(new Board(data),taskTitles,tr);seen=scoped.states;triagePartial=!!scoped.unavailable;readFailed=false;
        lastSearch={kind:"ok",rows:scoped.rows,matched:scoped.rows.length,unavailable:0,truncated:false,more:false,examined:scoped.rows.length};
        searchResult(lastSearch);return;
      }
      const [h,data]=await Promise.all([readHead().then(head=>({head,ok:true})).catch(()=>({head:undefined,ok:false})),nt.data()]);
      const titles=new Map(data.tasks.map(x=>[x.id,x.title]));
      const history=await checkedHistory(from,h.head);
      const rounds=[...history.records,...(h.head?[h.head]:[])];
      const r=await searchCaptures({from,to,taskId:capturedScope||undefined,query:capturedQuery,limit:60},
        rounds,id=>id==="free"||titles.has(id));
      const status=r.kind==="ok"?await readCaptureTriage(r.rows,rounds).catch(()=>undefined):undefined;
      if(t!==seq||!dialog.open)return;
      readFailed=!h.ok||!!history.unavailable;
      taskTitles=titles;noteOwners=focusOwnerNames(new Board(data),titles,tr);populate(capturedScope);scopeCaption295();seen=status?.rows??new Map();triagePartial=!status||!!status.unavailable;lastSearch=r;searchResult(r);
    }catch{if(t===seq&&dialog.open)searchResult(undefined)}
    finally{if(t===seq){busy=false;wait()}}
  }
  async function open(c:Context={}){
    if(dialog.open||write)return;
    activeTrigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    roundScope=c.round;to=c.round?bjDay(c.round.runs[0]):c.day??bjDay(Date.now());onlyPending=c.round?true:c.pending??remembered.pending;
    lastSearch=undefined;query.value=remembered.query;labels();populate(c.taskId??remembered.task);
    filters.open=false;filterJump.setAttribute("aria-expanded","false");scopeCaption295();clearConfirm();
    dialog.showModal();h2.focus({preventScroll:true});void run();
  }
  exitRound.onclick=()=>{
    if(!roundScope||write)return;
    roundScope=undefined;to=remembered.to||bjDay(Date.now());onlyPending=remembered.pending;
    query.value=remembered.query;period.value=remembered.period;
    populate(remembered.task);lastSearch=undefined;filters.open=false;labelView();h2.focus({preventScroll:true});void run();
  };
  let composing=false,compositionEnd=-Infinity;
  query.addEventListener("compositionstart",()=>{composing=true});
  query.addEventListener("compositionend",()=>{composing=false;compositionEnd=performance.now()});
  query.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing&&!composing&&e.keyCode!==229&&performance.now()-compositionEnd>120){e.preventDefault();e.stopPropagation();applyFilters295()}};
  pendingTab.onclick=()=>{if(write)return;onlyPending=true;remember();labelView();clearConfirm();resetTaskBox();if(lastSearch&&!busy)searchResult(lastSearch);else void run()};
  allTab.onclick=()=>{if(write)return;onlyPending=false;remember();labelView();clearConfirm();resetTaskBox();if(lastSearch&&!busy)searchResult(lastSearch);else void run()};
  go.onclick=applyFilters295;scope.onchange=period.onchange=()=>void run();
  yes.onclick=()=>{const verified=picked;if(verified)void promote(verified.row,verified.prior,true,verified.button)};
  cancel.onclick=()=>{const b=picked?.button;clearConfirm();b?.focus({preventScroll:true})};
  close.onclick=()=>{if(!write)dialog.close()};
  dialog.oncancel=e=>{if(write)e.preventDefault()};
  dialog.onclose=()=>{remember();seq++;busy=false;clearConfirm();list.replaceChildren();activeTrigger?.focus({preventScroll:true});activeTrigger=null};
  return {open,laterCount:async (round:Round)=>{const result=await readRoundLater295(round);return result&&!result.unavailable?result.pending:undefined}};
  
}