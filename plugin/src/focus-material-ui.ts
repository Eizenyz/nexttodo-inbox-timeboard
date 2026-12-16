import "./focus-material.css";
import {MATERIAL_MAX,confirmsMaterial,materialWebUrl,readTaskMaterial,saveTaskMaterial,validMaterialTask,type MaterialDeps,type MaterialRead,type MaterialRow} from "./focus-material";

type Translate=(zh:string,en:string)=>string;
const create=<K extends keyof HTMLElementTagNameMap>(tag:K,className:string)=>{const n=document.createElement(tag);n.className=className;return n};
const button=(name:string,classes:string)=>{const b=create("button",classes);b.type="button";b.textContent=name;return b};
type View={read?:MaterialRead;draft:string;editing:boolean;revision:string|null;receipt?:MaterialRow;pending:boolean;reading:boolean;message:string};
const empty=():View=>({draft:"",editing:false,revision:null,pending:false,reading:false,message:""});

// Attach beside the continuation hint; the selected task may be shown before
// the timer starts. The mount never chooses a task itself.
export function installStudyMaterial(root:HTMLElement,tr:Translate,getTarget:()=>string,canAccessTask:MaterialDeps["canAccessTask"]){
  const deps:MaterialDeps={storage:nt.storage,canAccessTask,id:()=>nt.id()};
  root.classList.add("studyMaterial");root.hidden=true;
  const details=create("details","materialDetails"),summary=create("summary","materialSummary");
  const label=create("span","materialLabel"),teaser=create("span","materialTeaser");
  const contents=create("div","materialContents"),saved=create("p","materialSaved"),tools=create("div","materialActions");
  const edit=button(tr("编辑","Edit"),"materialEdit"),copy=button(tr("复制","Copy"),"materialCopy"),
    visit=button(tr("打开网页","Open webpage"),"materialVisit"),reload=button(tr("重新核对","Check again"),"materialReload");
  const editor=create("div","materialEditor"),input=create("input","materialInput"),help=create("p","materialHelp");
  const formActions=create("div","materialActions"),commit=button(tr("保存","Save"),"materialCommit"),
    cancel=button(tr("取消","Cancel"),"materialCancel"),clear=button(tr("清除资料","Clear material"),"materialClear");
  const status=create("p","materialStatus");status.setAttribute("role","status");
  input.type="text";input.maxLength=MATERIAL_MAX;input.autocomplete="off";
  input.setAttribute("aria-label",tr("科研资料，一行","Research material, one line"));
  input.placeholder=tr("网址、Obsidian 笔记路径或文件名","A URL, Obsidian note path, or file name");
  help.textContent=tr("只存一行文字。网页确认后打开；本地或 Obsidian 内容只可复制。",
    "One line of text. Web links open after confirmation; local and Obsidian paths can only be copied.");
  summary.append(label,teaser);tools.append(visit,copy,edit,reload);formActions.append(commit,cancel,clear);
  editor.append(input,help,formActions);contents.append(saved,tools,editor,status);details.append(summary,contents);root.replaceChildren(details);
  let task="",state=empty(),opening=false,composing=false,seq=0;
  const uncertain=new Map<string,MaterialRow>();
  const target=()=>{const id=getTarget();return validMaterialTask(id)?id:""};
  const correct=(who:string,s:View)=>who===task&&who===target()&&s===state;
  const note=(s:View,msg:string)=>{s.message=msg;if(s===state)draw()};
  const problem=(s:MaterialRead["status"]|"stale"|"invalid")=>({
    ready:"",
    invisible:tr("此事项不可见，未读取或修改资料。","This task is unavailable; material was not read or changed."),
    unavailable:tr("资料暂时没读完整，未覆盖。","Material is not fully available; nothing was overwritten."),
    conflict:tr("有不同版本，未任选一个，也未覆盖。","Different versions exist; none was selected or overwritten."),
    capacity:tr("资料记录已达到存储上限，未保存。","Material storage limit reached; not saved."),
    stale:tr("资料已在别处变化，草稿仍在；重新核对后再编辑。","Material changed elsewhere. Draft kept; check before editing again."),
    invalid:tr("请填写一行资料，最多 280 个字符。","Enter a single line of up to 280 characters.")
  }[s]);
  const updateText=(e:HTMLElement,text:string)=>{if(e.textContent!==text)e.textContent=text};
  function draw(){
    const s=state,r=s.read?.status==="ready"?s.read:undefined,line=r?.row?.text??"";
    updateText(label,tr("科研资料","Research material"));
    updateText(teaser,line|| (r?tr("添加资料","Add material"):""));
    teaser.title=line;updateText(saved,line);saved.hidden=!line;
    copy.hidden=!line;visit.hidden=!materialWebUrl(line);
    edit.hidden=!r||s.editing||!!s.receipt;
    updateText(edit,line?tr("编辑","Edit"):tr("添加资料","Add material"));
    reload.hidden=!(s.receipt||s.read&&s.read.status!=="ready"||s.editing&&s.revision!==(r?.row?.id??null));
    // Keep intermediate IME and cursor intact during ordinary timer paints.
    editor.hidden=!s.editing;
    commit.disabled=s.pending||!r?.room||!!s.receipt||s.revision!==(r.row?.id??null);
    cancel.disabled=s.pending||!!s.receipt;
    clear.hidden=!line;clear.disabled=s.pending||!r?.clearRoom||!!s.receipt||s.revision!==(r.row?.id??null);
    input.readOnly=s.pending||!!s.receipt;
    visit.disabled=opening||s.pending||!!s.receipt;reload.disabled=s.pending||s.reading;
    status.hidden=!s.message;updateText(status,s.message);
  }
  async function refresh(){
    if(!task||state.pending)return;
    const who=task,s=state,n=++seq;
    s.reading=true;draw();
    const reading=await readTaskMaterial(who,deps);
    if(!correct(who,s)||n!==seq)return;
    s.reading=false;s.read=reading;
    if(s.receipt){
      if(confirmsMaterial(reading,s.receipt)){
        uncertain.delete(who);s.receipt=undefined;s.editing=false;s.draft="";input.value="";
        note(s,tr("已核对保存。","Save confirmed."));return;
      }
      note(s,tr("还不能确认上次写入。草稿已保留，不会自动重试。","The previous write is still unconfirmed. The draft is kept; no retry was made."));
      return;
    }
    if(reading.status!=="ready"){note(s,problem(reading.status));return}
    if(s.editing&&s.revision!==(reading.row?.id??null)){note(s,problem("stale"));return}
    note(s,reading.room||!reading.row?.text?"":problem("capacity"));
  }
  function paint(){
    const who=target();root.hidden=!who;
    if(who===task)return;
    task=who;seq++;state=empty();details.open=false;input.value="";composing=false;
    if(who){
      const receipt=uncertain.get(who);
      if(receipt){state.receipt=receipt;state.editing=true;state.draft=receipt.text;input.value=receipt.text}
      void refresh();
    }
    draw();
  }
  details.addEventListener("toggle",()=>{if(details.open)void refresh()});
  edit.onclick=()=>{
    const r=state.read;if(r?.status!=="ready"||state.receipt||!task)return;
    state.revision=r.row?.id??null;state.draft=r.row?.text??"";input.value=state.draft;state.editing=true;
    note(state,r.room?"":problem("capacity"));input.focus({preventScroll:true});
  };
  cancel.onclick=()=>{
    if(state.pending||state.receipt)return;
    state.editing=false;state.draft="";input.value="";note(state,"");
    edit.focus({preventScroll:true});
  };
  reload.onclick=()=>void refresh();
  input.addEventListener("compositionstart",()=>{composing=true});
  input.addEventListener("compositionend",()=>{composing=false;state.draft=input.value});
  input.oninput=()=>{state.draft=input.value};
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229&&!composing){e.preventDefault();e.stopPropagation();if(!commit.disabled)void submit(false)}
  };
  async function submit(remove:boolean){
    if(!task||!state.editing||(remove?clear.disabled:commit.disabled))return;
    const who=task,s=state;
    if(!remove&&!input.value.trim()){
      note(s,tr("请填入资料；要删除已有资料，请点「清除资料」。","Enter material, or use Clear material to remove the saved line."));
      return;
    }
    s.pending=true;note(s,"");
    const result=await saveTaskMaterial({taskId:who,text:remove?"":input.value,expectedRevision:s.revision},deps);
    if(result.status==="unknown"){uncertain.set(who,result.receipt);s.receipt=result.receipt}
    s.pending=false;
    if(!correct(who,s))return;
    if(result.status==="saved"||result.status==="unchanged"){
      s.read=result.value;s.editing=false;s.draft="";input.value="";
      note(s,remove?tr("已清除资料。","Material cleared."):tr("资料已保存。","Material saved."));edit.focus({preventScroll:true});
    } else if(result.status==="unknown"){
      note(s,tr("尚未确认写入。草稿已保留，请先重新核对。","Write unconfirmed. Draft kept; check before doing anything else."));
    } else {
      note(s,problem(result.status));
      if(result.status==="stale")void refresh();
    }
  }
  commit.onclick=()=>void submit(false);
  clear.onclick=()=>void submit(true);
  copy.onclick=async()=>{
    const s=state,who=task,line=s.read?.status==="ready"?s.read.row?.text:"";
    if(!line||!correct(who,s))return;
    try {
      await navigator.clipboard.writeText(line);
      if(correct(who,s))note(s,tr("已复制。","Copied."));
    } catch {
      if(!correct(who,s))return;
      const selected=window.getSelection(),range=document.createRange();
      range.selectNodeContents(saved);selected?.removeAllRanges();selected?.addRange(range);
      note(s,tr("已选中文字。请用设备的复制操作。","Text selected. Use your device’s copy command."));
    }
  };
  visit.onclick=async()=>{
    const who=task,s=state,row=s.read?.status==="ready"?s.read.row:undefined,url=materialWebUrl(row?.text??"");
    if(!row||!url||opening||!correct(who,s))return;
    opening=true;draw();
    try {
      const prompt=tr("在浏览器打开这个网址？","Open this address in your browser?")+"\n"+url;
      if(!await nt.ui.confirm(prompt)||!correct(who,s))return;
      const fresh=await readTaskMaterial(who,deps);
      if(!correct(who,s))return;
      if(!confirmsMaterial(fresh,row)){note(s,tr("资料或事项已变化，未打开。","The material or task changed. Nothing was opened."));return}
      await nt.ui.openUrl(url);
    } catch {if(correct(who,s))note(s,tr("没能打开网页；可以复制网址。","Could not open the page. You can copy the address."))}
    finally {opening=false;draw()}
  };
  paint();
  return {paint,check:refresh};
}
