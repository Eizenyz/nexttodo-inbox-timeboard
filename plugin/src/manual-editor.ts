import {bjDay} from "./focus";
import {saveManual,removeManual,undoManual,type ManualDraft,type ManualBook,type ManualRecord} from "./focus-backfill";

type Tr=(zh:string,en:string)=>string;
type State={day:string;titles:ReadonlyMap<string,string>;book:ManualBook|undefined;ready:boolean};
export function installManual(tr:Tr,state:()=>State,refresh:()=>Promise<void>,announce:(v:string,ok?:boolean)=>void){
  const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T;
  const label=(id:string,text:string)=>{const node=$(id);if(node.textContent!==text)node.textContent=text};
  const dialog=$<HTMLDialogElement>("manualDialog"),form=$("manualForm");
  const day=$<HTMLInputElement>("manualDay"),from=$<HTMLInputElement>("manualFrom"),to=$<HTMLInputElement>("manualTo"),task=$<HTMLSelectElement>("manualTask");
  const save=$<HTMLButtonElement>("manualSave"),check=$<HTMLButtonElement>("manualCheck"),manage=$<HTMLDetailsElement>("manualManage");
  const add=$<HTMLButtonElement>("newManual");
  let edit:ManualRecord|undefined, busy=false, uncertain=false, stamp="";
  function bind(){
    label("manualTitle",tr("补记与更正","Manual entries"));
    label("newManual",tr("补记专注","Add past focus"));
    label("manualHelp",tr("请填确定的过去时段（北京时间）。跨午夜或中间暂停，要分开补记。这里只能更正手动补记，原计时记录不动。","Enter one known past interval in Beijing time. Split at midnight or pauses. Only manual entries can be corrected."));
    label("manualDayLabel",tr("日期","Date"));label("manualFromLabel",tr("开始（0900 或 09:00）","Start (0900 or 09:00)"));
    label("manualToLabel",tr("结束（当天最晚 24:00）","End (24:00 at latest)"));
    label("manualTaskLabel",tr("关联事项（可选）","Related task (optional)"));
    label("manualSave",tr("保存补记","Save entry"));label("manualCheck",tr("核对已保存记录","Check saved entry"));
    $("manualClose").setAttribute("aria-label",tr("关闭","Close"));
  }
  function checkLabel(s="",lock=false){
    uncertain=lock;
    label("manualError",s);$("manualError").hidden=!s;check.hidden=!lock;save.disabled=lock||busy;
  }
  function timeValue(input:HTMLInputElement){
    const v=input.value.trim();
    return /^\d{4}$/.test(v)?v.slice(0,2)+":"+v.slice(2):v;
  }
  for(const input of [from,to])input.addEventListener("blur",()=>{input.value=timeValue(input)});
  function populate(titles:ReadonlyMap<string,string>,preserve:string){
    const values=[["",tr("自由专注（不关联）","Untitled focus (unlinked)")],...titles];
    if(preserve&&!titles.has(preserve))values.push([preserve,tr("保留原关联（当前不可见）","Keep original task (not visible)")]);
    task.replaceChildren(...values.map(([id,v])=>new Option(v,id)));
    task.value=preserve;
  }
  function open(r?:ManualRecord){
    if(dialog.open||busy||!state().ready)return;
    const current=state(),draft=r?.draft;
    edit=r;label("manualSave",r?tr("保存更正","Save correction"):tr("保存补记","Save entry"));day.value=draft?.day??current.day;day.max=bjDay(Date.now());
    from.value=draft?.from??"";to.value=draft?.to??"";
    const keep=draft?.taskId??"";populate(current.titles,keep==="free"?"":keep);
    label("manualDialogHeading",r?tr("更正补记","Correct manual entry"):tr("补记一段专注","Add a past focus interval"));
    checkLabel();dialog.showModal();(r?from:day).focus();
  }
  function note(kind:string){
    if(kind==="invalid")return tr("请填同一天的有效过去时段，结束晚于开始。跨午夜需拆成两笔。","Enter a valid past interval in one day. If it crosses midnight, split the entry.");
    if(kind==="overlap")return tr("这段与已计时或已补记的时间重叠，未保存。","This overlaps a timer or an existing manual entry; nothing saved.");
    if(kind==="stale")return tr("记录已变化。先刷新核对，不会覆盖另一端的更正。","Record changed. Check what is saved; another correction is not overwritten.");
    if(kind==="unavailable")return tr("有关记录暂时读不到，未写入。先核对再试。","Relevant records are unavailable; nothing written. Check first.");
    return tr("无法确认是否保存，不要重复提交。请先核对。","Save status is unknown. Check first; do not submit again.");
  }
  function disable(value:boolean){
    for(const n of [day,from,to,task,save,check,$<HTMLButtonElement>("manualClose")])n.disabled=value;
    if(!value)save.disabled=uncertain;
  }
  async function saveEntry(){
    if(busy||uncertain)return;
    const expected=edit?{id:edit.id,tip:edit.tip}:undefined;
    const draft:ManualDraft={day:day.value,from:timeValue(from),to:timeValue(to),...(task.value?{taskId:task.value}:{})};
    busy=true;disable(true);let result;
    try{result=await saveManual(draft,expected,Date.now())}catch{result={kind:"unconfirmed"}}
    finally{busy=false;disable(false)}
    if(result.kind==="saved"){
      dialog.close();await refresh();announce(expected?tr("已更正这笔补记，原计时没改。","Manual entry corrected; original timer records unchanged."):
        tr("已补记，原计时和事项均未改。","Manual entry saved; timer records and tasks were not changed."),true);
      manage.open=true;
    }else{
      checkLabel(note(result.kind),["unconfirmed","stale","unavailable"].includes(result.kind));
    }
  };
  save.onclick=()=>void saveEntry();
  form.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&!e.isComposing&&e.target instanceof HTMLInputElement){
      e.preventDefault();if(!e.repeat)void saveEntry();
    }
  });
  check.onclick=async()=>{
    if(busy)return;
    busy=true;disable(true);try{await refresh()}finally{busy=false;disable(false)}
    dialog.close();manage.open=true;
    announce(tr("已重新读取账本，请在「补记与更正」核对。未自动重试。","Journal re-read. Check manual entries. No automatic retry."),true);
  };
  add.onclick=()=>open();
  $("manualClose").onclick=()=>{if(!busy)dialog.close()};
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
  function actionable(r:ManualRecord,what:"edit"|"remove"|"undo",txt:string){
    const node=document.createElement("button");node.type="button";node.dataset.manualAction=what;node.dataset.manualId=r.id;
    node.textContent=txt;return node;
  }
  function paint(){
    const {day:d,book,titles,ready}=state();
    add.disabled=busy||!ready||d>bjDay(Date.now());
    const records=book?.records.filter(x=>x.day===d)??[];
    manage.hidden=!records.length;
    const key=JSON.stringify([records.map(r=>[r.id,r.tip,titles.get(r.lastDraft.taskId??"")]),nt.context.language,busy]);
    if(key===stamp)return;
    stamp=key;
    const nodes=records.map(r=>{
      const item=document.createElement("div"),summary=document.createElement("span"),actions=document.createElement("div");
      item.className="manualRow";summary.className="manualSummary";actions.className="manualActions";
      const d=r.lastDraft;
      const name=d.taskId&&d.taskId!=="free"?titles.get(d.taskId)??tr("原关联不可见","Task unavailable"):tr("自由专注","Untitled focus");
      summary.textContent=d.from+"–"+d.to+" · "+name+(!r.draft?tr(" · 已撤回"," · Withdrawn"):"");
      if(r.draft)actions.append(actionable(r,"edit",tr("更正","Correct")),actionable(r,"remove",tr("撤回","Withdraw")));
      if(r.canUndo)actions.append(actionable(r,"undo",r.draft?tr("撤销一步","Undo last"):tr("恢复","Restore")));
      for(const b of actions.querySelectorAll("button"))b.disabled=busy;
      item.append(summary,actions);return item;
    });
    $("manualRows").replaceChildren(...nodes);
  }
  $("manualRows").onclick=async e=>{
    const node=(e.target as HTMLElement).closest<HTMLButtonElement>("[data-manual-action]");
    const r=state().book?.records.find(x=>x.id===node?.dataset.manualId),op=node?.dataset.manualAction;
    if(!node||!r||busy)return;
    if(op==="edit"){open(r);return}
    if(op!=="remove"&&op!=="undo")return;
    busy=true;paint();let result;
    try{result=op==="remove"?await removeManual(r.id,r.tip,Date.now()):await undoManual(r.id,r.tip,Date.now())}
    catch{result={kind:"unconfirmed"}}
    finally{busy=false;paint()}
    await refresh();
    if(result.kind==="saved")announce(op==="remove"?tr("已撤回这笔补记，可在此恢复。","Manual entry withdrawn; you can restore it here."):
      tr("已撤销上一步。","Last manual change undone."),true);
    else announce(note(result.kind));
  };
  return {bind,paint};
}
