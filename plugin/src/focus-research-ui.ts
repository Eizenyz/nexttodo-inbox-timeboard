import "./focus-research.css";
import {installStudyMaterial} from "./focus-material-ui";
import {milestonesUi} from "./focus-tools-ui29";
import {focusOwnerKey,type Round} from "./focus";
import {addIdea,captureKindLabel,getResume,ideasFor,ideasOnDay,sameNoteRound,setResume,validResumeTask,type CaptureKind,type NoteRound} from "./focus-notes";

type T=(zh:string,en:string)=>string;
type Timer={ready:boolean;round?:Round;capture:boolean;task?:string};
const hh=(t:number)=>new Date(t+8*3600_000).toISOString().slice(11,16);
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string)=>{
  const x=document.createElement(tag);if(cls)x.className=cls;return x;
};
const idem=(n:HTMLElement,s:string)=>{if(n.textContent!==s)n.textContent=s};
const text=(n:HTMLElement,s:string)=>{n.textContent=s};
const button=()=>{const b=make("button");b.type="button";return b};

export function installResearchNotes(root:HTMLElement,tr:T,read:()=>Timer,onSaved:()=>void,onRecent?:(id:string)=>void){
  root.classList.add("researchNotes");root.hidden=true;
  const caption=make("p","researchLabel"), ideaStatus=make("p","researchStatus captureStatus295"),input=make("input"), save=button(), progress=button(), ideaRow=make("div","researchRow captureRow294"), ideas=make("details","researchIdeaDetails"), summary=make("summary"), list=make("ol");
  const resume=make("details","researchResume"), resumeTitle=make("summary"), context=make("p","researchHint"),
    resumeRow=make("div","researchRow"), next=make("input"), commit=button(), status=make("p","researchStatus");
  for(const entry of [input,next]){entry.type="text";entry.maxLength=240;entry.autocomplete="off"}
  caption.id=root.id+"CaptureHint295";input.setAttribute("aria-describedby",caption.id);input.enterKeyHint="done";
  status.setAttribute("role","status");ideaStatus.setAttribute("role","status");ideaStatus.hidden=true;
  progress.className="captureProgress294";progress.hidden=true;ideaRow.append(input,save,progress);ideas.append(summary,list);resumeRow.append(next,commit);resume.append(resumeTitle,context,resumeRow);
  const resumePreview=make("p","resumePreview27");resumePreview.hidden=true;
  const materialHost=make("div"),milestoneHost=make("div");
  root.append(caption,ideaRow,ideaStatus,ideas,resume,resumePreview,materialHost,milestoneHost,status);
  const milestones=milestonesUi(milestoneHost,tr,read);
  const material=installStudyMaterial(materialHost,tr,()=>{
    const snapshot=read();return snapshot.ready?snapshot.task??"":"";
  },
    async id=>(await nt.data()).tasks.some(value=>value.id===id&&!value.dropped));
  resume.addEventListener("toggle",()=>{resumePreview.hidden=resume.open||resume.hidden||!resumePreview.textContent});
  let round:NoteRound|undefined, task="", thought=0, nextTip:string|null=null, loaded=false, pending=false, generation=0, revision=0;
  let ideaReceipt="",resumeReceipt="",phase="idle";let hintDirty=false;let ideaStamp="";
  const statusMsg=(s:string,e=ideaStatus)=>{if(e.textContent!==s)e.textContent=s;e.hidden=!s};
  const resumeName=()=>tr("下次从哪继续","Pick up here next time");
  const updateEnable=()=>{
    input.disabled=save.disabled=progress.disabled=pending||!!ideaReceipt;
    next.disabled=commit.disabled=!loaded||pending||!!resumeReceipt;
  };
  const recent=button();recent.className="captureFindButton";recent.hidden=true;root.append(recent);
  recent.onclick=()=>{if(task)onRecent?.(task)};
  const check=()=>{
    void readIdeas();void readHint();void milestones.load();
  };
  async function readIdeas(){
    const expected=round,token=++generation;
    if(!expected)return;
    try{
      const result=await ideasFor(expected);
      if(token!==generation)return;
      if(ideaReceipt){
        if(result.rows.some(x=>x.id===ideaReceipt)){
          input.value="";ideaReceipt="";statusMsg(tr("灵感已保存","Idea saved"));
        }else if(!result.unavailable){
          ideaReceipt="";statusMsg(tr("未找到刚才那条，文字已保留。核对后可以再保存。","The idea was not found. Your draft is kept; check before trying again."));
        }
      }
      const stamp=JSON.stringify(result);
      if(stamp!==ideaStamp){
        ideaStamp=stamp;thought=result.rows.length;
        list.replaceChildren(...result.rows.map(i=>{
          const li=make("li"),time=make("time"),line=make("span"),tag=make("small","captureKind294");
          text(time,hh(i.at));text(tag,captureKindLabel(i.kind,tr));tag.dataset.kind=i.kind??"unknown";
          line.append(tag,document.createTextNode(i.text));li.append(time,line);return li;
        }));
      }
      idem(summary,tr("本轮随手记","Ideas this round")+" · "+thought+(result.unavailable?tr("（有记录未读到）"," (some unreadable)"):""));
      ideas.hidden=!thought&&!result.unavailable;
    }catch{
      if(token!==generation)return;
      ideas.hidden=false;idem(summary,tr("暂时未读到这轮的随手记","Could not read this round's ideas"));
    }
    updateEnable();
  }
  async function readHint(){
    const who=task,ticket=++revision;
    if(!who)return;
    try{
      const r=await getResume(who);
      if(ticket!==revision)return;
      if(!r.conflict&&!r.unavailable&&resumeReceipt){
        if(r.row?.id===resumeReceipt){
          next.value=r.row.text;hintDirty=false;statusMsg(tr("接续提示已保存","Continuation hint saved"),status);
        }else statusMsg(tr("未确认接续提示；草稿已保留。","Hint not verified; draft kept."),status);
        resumeReceipt="";
      }
      const staleDraft=hintDirty&&nextTip!==(r.row?.id??null)&&!r.conflict&&!r.unavailable;const label=staleDraft?tr("另一处已更新提示。请收起重开计时页核对，未覆盖。","The hint changed elsewhere. Reopen the timer to check; not overwritten."):r.conflict?tr("提示出现不同版本，需核对，未任选一个。","Conflicting hint versions; none selected."):
        r.unavailable?tr("提示没读完整，可重新打开核对。","Hint unavailable. Reopen to check."):r.row?.text??"";
      if(!hintDirty)next.value=r.row?.text??"";
      loaded=!r.unavailable&&!r.conflict&&!staleDraft;if(!staleDraft)nextTip=r.row?.id??null;
      idem(resumeTitle,label&&loaded?resumeName()+" · "+tr("已有提示","Saved"):resumeName());
      idem(context,label);context.hidden=!label;
      idem(resumePreview,label);resumePreview.hidden=resume.open||!label;
    }catch{
      if(ticket!==revision)return;
      loaded=false;text(context,tr("暂时未读到提示","Cannot read hint yet"));context.hidden=false;
      idem(resumePreview,context.textContent??"");resumePreview.hidden=resume.open;
    }
    updateEnable();
  }
  function paint(){
    const s=read(),visible=s.ready&&(!!s.round||!!s.task),nowTask=s.ready&&s.task&&validResumeTask(s.task)?s.task:"";
    root.hidden=!visible;milestones.update();
    if(!visible&&phase==="idle"&&!round&&!task){material.paint();return}
    if(!s.round||!round||!sameNoteRound(s.round,round)){
      if(round||s.round){
        const unsubmitted=!!input.value.trim();
        round=s.round;input.value="";ideaReceipt="";thought=0;ideaStamp="";generation++;ideas.open=false;ideas.hidden=true;list.replaceChildren();statusMsg("");
        if(unsubmitted)statusMsg(tr("上一轮草稿未保存，没有记到新一轮。","The previous draft was not saved or attached to this round."));
        if(round)void readIdeas();
      }
    }
    if(nowTask!==task){
      task=nowTask;loaded=false;nextTip=null;hintDirty=false;revision++;next.value="";resumeReceipt="";resume.open=false;
      idem(context,"");context.hidden=true;idem(resumeTitle,resumeName());idem(resumePreview,"");resumePreview.hidden=true;
      if(task)void readHint();
    }
    const current=s.capture&&!!round&&s.ready,nextPhase=current?"capture":visible?"view":"idle";
    const keepDraft=!current&&!!round&&!!input.value.trim();input.readOnly=keepDraft;
    phase=nextPhase;caption.hidden=ideaRow.hidden=!(current||keepDraft);ideaStatus.hidden=!ideaStatus.textContent||caption.hidden;progress.hidden=!current;resume.hidden=!task;recent.hidden=!task||!onRecent;idem(recent,tr("本事项随手记","Notes for this task"));
    idem(caption,keepDraft?tr("已到点 · 草稿保留，可选中文字","Time up · Draft kept, select text"):tr("回车＝晚点处理","Enter = save for later"));
    const place=tr("输入一句","Write one line");
    input.placeholder=place;input.setAttribute("aria-label",tr("随手记一下","Capture an idea"));idem(save,keepDraft?tr("选中文字","Select text"):tr("记下","Save idea"));
    save.title=keepDraft?"":tr("保存为晚点处理","Save for later");
    idem(progress,tr("记进展","Log progress"));progress.title=tr("保存为本轮进展","Save as round progress");
    next.placeholder=tr("例如：从引理 2.3 第二步继续","e.g. Resume at Lemma 2.3, step 2");
    next.setAttribute("aria-label",resumeName());idem(commit,tr("保存","Save"));
    material.paint();updateEnable();
  }
  const checkResult=(kind:string)=>kind==="invalid"?tr("请填一句有效文字（不超过 240 字）。","Enter a valid line of up to 240 characters."):
    kind==="stale"?tr("计时或提示已变化，先核对再保存。","The round or hint changed. Check before saving."):
    kind==="unavailable"?tr("未读到存储，未写入。","Storage unavailable; not written."):
    tr("尚未确认保存，已保留草稿；请先核对。","Save unconfirmed. Draft kept; verify before repeating.");
  async function submit(type:"idea"|"hint",category:CaptureKind="later"){
    const s=read(),expected=round,who=task,element=type==="idea"?input:next;
    if(type==="idea"&&!s.capture&&expected&&input.value.trim()&&!ideaReceipt){input.select();return}
    if(!s.ready||pending||type==="idea"&&(!expected||!s.capture||ideaReceipt||!input.value.trim())||
      type==="hint"&&(!who||s.task!==who||!loaded||resumeReceipt))return;
    const draft=element.value;
    const message=type==="idea"?ideaStatus:status;
    pending=true;updateEnable();statusMsg("",message);
    try{
      const result=type==="idea"?await addIdea(expected!,draft,Date.now(),category):await setResume(who,draft,nextTip);
      // Discard only the completed UI update, never rebind to a different task.
      if(type==="idea"?(!round||!expected||!sameNoteRound(round,expected)):task!==who)return;
      if(result.kind==="saved"){
        if(type==="idea")input.value="";else hintDirty=false;
        statusMsg(type==="idea"?result.kindConfirmed?tr("已记录 · ","Saved · ")+captureKindLabel(category,tr):
          tr("已记下，类型未确认","Note saved; category unconfirmed"):tr("接续提示已保存","Continuation hint saved"),message);
        check();onSaved();
      }else{
        if(result.kind==="unconfirmed"){
          if(type==="idea")ideaReceipt=result.row?.id??"";else resumeReceipt=result.row?.id??"";
        }
        statusMsg(checkResult(result.kind),message);
        if(result.kind==="unconfirmed"||result.kind==="stale")check();
      }
    }finally{
      pending=false;updateEnable();
      if(type==="idea"&&read().capture&&!input.disabled)input.focus({preventScroll:true});
    }
  }
  next.oninput=()=>{hintDirty=true};save.onclick=()=>void submit("idea");progress.onclick=()=>void submit("idea","progress");commit.onclick=()=>void submit("hint");
  for(const [who,node] of [["idea",input],["hint",next]] as const){
    let composing=false,lastCompositionEnd=-Infinity;
    node.addEventListener("compositionstart",()=>{composing=true});
    node.addEventListener("compositionend",()=>{composing=false;lastCompositionEnd=performance.now()});
    node.onkeydown=e=>{
      if(e.key==="Enter"&&!e.isComposing&&!composing&&e.keyCode!==229&&performance.now()-lastCompositionEnd>120){
        e.preventDefault();e.stopPropagation();if(!e.repeat)void submit(who);
      }
    };
  }
  return {paint,check};
}

export function installResearchHistory(root:HTMLDetailsElement,tr:T,read:()=>{day:string;ready:boolean;rounds:NoteRound[];titles:Map<string,string>}){
  const summary=make("summary"),body=make("div","researchHistoryRows");
  root.classList.add("researchNotes");root.replaceChildren(summary,body);
  let seq=0,day="";
  async function refresh(){
    idem(summary,tr("当天的随手记","Ideas captured that day"));
    const now=read();
    if(now.day!==day){day=now.day;body.replaceChildren()}
    if(!root.open)return;
    const n=++seq;
    if(!now.ready){text(body,tr("需要先核对已读取的轮次。","Waiting for verified focus rounds."));return}
    try{
      const a=await ideasOnDay(now.day,now.rounds,id=>id==="free"||now.titles.has(id));
      if(n!==seq||!root.open||day!==now.day)return;
      if(!a.rows.length){text(body,tr("没有找到这一天可核对的灵感。","No verified ideas for this date."));return}
      body.replaceChildren(...a.rows.map(e=>{
        const item=make("div","researchHistoryRow"),head=make("small"),p=make("p");
        text(head,hh(e.at)+" · "+(now.titles.get(focusOwnerKey(e))??(e.folderId?tr("文件夹不可用","Folder unavailable"):tr("自由专注","Untitled focus")))+" · "+captureKindLabel(e.kind,tr));text(p,e.text);item.append(head,p);return item;
      }),...(a.unavailable?[document.createTextNode(tr("有内容暂时没读到。","Some notes unreadable."))]:[]));
    }catch{if(n===seq)text(body,tr("暂时没读到灵感。","Ideas are currently unavailable."))}
  }
  root.ontoggle=()=>void refresh();
  return {refresh};
}