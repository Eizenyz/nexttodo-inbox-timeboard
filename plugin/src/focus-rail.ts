import "./focus-rail.css";
import {addIdea,captureKindLabel,ideasFor,sameNoteRound,type CaptureKind,type NoteRound} from "./focus-notes";

type Lang=(zh:string,en:string)=>string;
type RailState={
  round?:NoteRound; mode:"running"|"paused"|"idle"; digits:string; owner:string; permitted:boolean; show:boolean; enabled:boolean;
};
const mk=<K extends keyof HTMLElementTagNameMap>(tag:K,cl?:string)=>{const el=document.createElement(tag);if(cl)el.className=cl;return el};
const put=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s};
const btn=(cl:string)=>{const b=mk("button",cl);b.type="button";return b};

export function installFocusRail(root:HTMLElement,tr:Lang,read:()=>RailState,actions:{toggle:(mode:"running"|"paused")=>void;details:()=>void;detailsLabel?:()=>string;recorded:()=>void}){
  root.classList.add("focusRailQuick");root.setAttribute("role","region");root.hidden=true;
  const strip=mk("div","quickStrip"),subject=mk("div","quickOwner"),name=mk("strong"), label=mk("small"), digits=mk("strong","quickDigits");
  digits.setAttribute("role","timer");digits.setAttribute("aria-live","off");
  const pause=btn("quickToggle"),idea=btn("quickNew"),details=btn("quickDetails");
  const composer=mk("div","quickComposer"),hint=mk("small","quickHint295"),input=mk("input"),save=btn("quickSave"),progress=btn("quickProgress294"),close=btn("quickClose"),receipt=mk("p","quickNotice");
  composer.hidden=true;composer.classList.add("quickHidden");
  input.type="text";input.autocomplete="off";input.maxLength=240;input.enterKeyHint="done";
  receipt.hidden=true;receipt.setAttribute("role","status");receipt.setAttribute("aria-live","polite");hint.id=root.id+"CaptureHint295";input.setAttribute("aria-describedby",hint.id);
  subject.append(name,label);strip.append(subject,digits,pause,idea,details);composer.append(hint,input,save,progress,close);root.append(strip,composer,receipt);
  let round:NoteRound|undefined, saving=false, pending="", pendingText="", composing=false, justComposed=-Infinity;
  let noticeTime=0;
  function say(s:string){clearTimeout(noticeTime);receipt.hidden=!s;put(receipt,s)}
  function closeEditor(focus:boolean){
    composer.hidden=true;idea.setAttribute("aria-expanded","false");
    if(focus&&document.activeElement!==idea)(idea.hidden?details:idea).focus({preventScroll:true});
  }
  function openEditor(){
    if(idea.disabled)return;
    composer.hidden=false;hint.hidden=false;idea.setAttribute("aria-expanded","true");
    input.focus({preventScroll:true});
  }
  async function confirm(){
    if(!round||!pending)return;
    const expected=round,id=pending;
    try{
      const r=await ideasFor(expected);
      if(!round||!sameNoteRound(round,expected)||id!==pending)return;
      if(r.rows.some(x=>x.id===id)){
        if(input.value===pendingText)input.value="";
        pending=pendingText="";
        say(tr("已记下，计时未变。","Idea saved; timer unchanged."));
        actions.recorded();
      }else if(!r.unavailable){
        pending=pendingText="";
        say(tr("未找到刚才的记录，文字仍保留。请核对后再提交。","No record found. Draft kept; check before submitting again."));
      }else say(tr("记录没读完整。先核对，不要重发。","Records are incomplete. Check again before resubmitting."));
    }catch{say(tr("暂时无法核对，文字仍保留。","Check unavailable. Draft kept."));}
    paint();
  }
  async function submit(category:CaptureKind="later"){
    const s=read(),expected=round;
    if(pending){void confirm();return}
    if(s.mode==="idle"&&input.value.trim()&&!composer.hidden){input.select();return}
    if(!s.enabled||!s.round||!expected||!sameNoteRound(s.round,expected)||s.mode==="idle"||!s.permitted||saving||!input.value.trim())return;
    const draft=input.value;saving=true;paint();say("");
    try{
      const result=await addIdea(expected,draft,Date.now(),category);
      if(!round||!sameNoteRound(round,expected))return;
      if(result.kind==="saved"){
        if(input.value===draft)input.value="";
        say(result.kindConfirmed?tr("已记录 · ","Saved · ")+captureKindLabel(category,tr):tr("已记下，类型未确认","Note saved; category unconfirmed"));actions.recorded();
        noticeTime=window.setTimeout(()=>say(""),3800);
      }else if(result.kind==="unconfirmed"){
        pending=result.row?.id??"";pendingText=draft;
        say(tr("尚未确认。文字保留，请先核对。","Unconfirmed. Draft kept; check first."));
      }else say(result.kind==="stale"?tr("当前轮次已变，没写入。请核对。","The current round changed. Nothing was written."):
        result.kind==="invalid"?tr("请填写一行不超过 240 字的文字。","Enter one line of up to 240 characters."):
          tr("暂时读不到计时，未写入。","Timer unavailable. Nothing was written."));
    }finally{saving=false;paint()}
  }
  function paint(){
    const s=read(),active=!!s.round&&s.mode!=="idle";
    if(s.round?(!round||!sameNoteRound(round,s.round)):!!round){
      if(input.value.trim()||pending)say(tr("上一轮未保存的草稿没有记到新一轮。","The previous unsaved draft did not carry into the new round."));
      else say("");
      input.value="";pending=pendingText="";composing=false;closeEditor(false);round=s.round;
    }
    const endedDraft=!active&&!!round&&!!input.value.trim()&&!composer.hidden;
    const on=(active||endedDraft)&&s.show;
    pause.hidden=idea.hidden=digits.hidden=endedDraft;
    root.hidden=!on;
    root.setAttribute("aria-label",tr("当前专注快捷栏","Current focus shortcuts"));
    if(!on)return;
    put(name,s.owner);name.title=s.owner;
    put(label,endedDraft?tr("已到点 · 草稿保留","Time up · Draft kept"):s.mode==="paused"?tr("已暂停","Paused"):tr("专注中","Focusing"));
    put(digits,s.digits);digits.setAttribute("aria-label",tr("当前计时 ","Current timer ")+s.digits);
    put(pause,s.mode==="paused"?tr("继续","Resume"):tr("暂停","Pause"));
    pause.disabled=!s.enabled;
    put(idea,tr("记一下","Idea"));idea.disabled=!s.permitted||!s.enabled;
    const detailsLabel=actions.detailsLabel?.();
    put(details,detailsLabel??tr("详情","Details"));
    details.setAttribute("aria-label",detailsLabel?tr("返回专注","Back to focus"):tr("打开完整番茄钟","Open full focus timer"));
    put(save,pending?tr("核对","Check"):endedDraft?tr("选中文字","Select text"):tr("保存","Save"));save.disabled=saving||(!endedDraft&&(!s.enabled||!s.permitted));
    input.readOnly=!!pending||!s.permitted||endedDraft;
    input.placeholder=tr("输入一句","Write one line");hint.hidden=!active||composer.hidden;
    put(hint,tr("回车＝晚点处理","Enter = save for later"));
    input.setAttribute("aria-label",tr("快速记一下","Capture a quick idea"));
    save.title=endedDraft||pending?"":tr("保存为晚点处理","Save for later");
    put(progress,tr("记进展","Log progress"));progress.title=tr("保存为本轮进展","Save as round progress");
    progress.hidden=endedDraft||!!pending;progress.disabled=saving||!s.enabled||!s.permitted;
    put(close,"×");close.setAttribute("aria-label",tr("收起输入","Close quick input"));
    if(!s.permitted&&!composer.hidden)closeEditor(false);
    composer.classList.toggle("quickHidden",!!composer.hidden);
  }
  pause.onclick=()=>{const s=read();if(s.enabled&&s.mode!=="idle")actions.toggle(s.mode)};
  idea.onclick=()=>{if(composer.hidden)openEditor();else closeEditor(true);paint()};
  details.onclick=actions.details;save.onclick=()=>void submit();progress.onclick=()=>void submit("progress");close.onclick=()=>{closeEditor(true);paint()};
  input.addEventListener("compositionstart",()=>{composing=true});
  input.addEventListener("compositionend",()=>{composing=false;justComposed=performance.now()});
  composer.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229||composing)return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeEditor(true);paint()}
    if(e.key==="Enter"&&e.target===input){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat&&performance.now()-justComposed>120)void submit();
    }
  };
  return {paint,visible:()=>!root.hidden,moreFocus:()=>details.focus({preventScroll:true})};
}