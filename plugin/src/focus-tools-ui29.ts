import {MINUTE, type Round} from "./focus";
import {readPins,setPin,readMilestones,addMilestone,dropMilestone,type Pin,type Milestone,readRestSetting,setRestSetting} from "./focus-tools29";
import {readRoundOutcomes} from "./focus-outcomes";
import {natural,ended,MAX_TAIL,saveTail,type TailRow} from "./focus-extra";
import "./focus29.css";

type Tr=(a:string,b:string)=>string;
const node=<K extends keyof HTMLElementTagNameMap>(k:K,text="")=>{const n=document.createElement(k);n.textContent=text;return n};
const text=(n:HTMLElement,v:string)=>{if(n.textContent!==v)n.textContent=v};
const button=(s:string)=>{const b=node("button",s);b.type="button";return b};
function explain(kind:string,tr:Tr){
 return kind==="limit"?tr("已到上限，请先移除一条。","Limit reached. Remove one first."):
 kind==="invalid"?tr("请核对输入。","Check what you entered."):
 tr("未确认改动，请先重新打开核对。","Change not confirmed. Reopen to verify.");
}
const dtime=(v:number)=>new Date(v+8*3_600_000).toISOString().slice(0,19);
export function tailSheet(r:Round,existing:TailRow|undefined,tr:Tr,after:()=>void,undo=false){
 if(!natural(r)||!undo&&r.restUntil!==undefined||undo&&existing?.end==null)return;
 const d=node("dialog"),s=node("section"),title=tr("补记到点后实际专注","Confirm focus after the timer"),cap=ended(r),now=Date.now();
 const max=Math.min(now,cap+MAX_TAIL),input=node("input"),message=node("p"),yes=button(undo?tr("撤销该笔补记","Undo this added time"):tr("确认补记","Confirm extra focus")),cancel=button(tr("取消","Cancel"));
 d.className="focusSheet28 extraSheet29";d.setAttribute("aria-label",title);
 input.type="datetime-local";input.step="1";input.value=dtime(max);input.min=dtime(cap+1000);input.max=dtime(max);
 const l=node("label",tr("实际做到（北京时间）","Actually worked until (Beijing time)"));l.append(input);
 message.setAttribute("role","status");yes.className="primary";yes.disabled=!undo&&max<cap+1000;
 const bar=node("div");bar.className="buttons28";bar.append(yes,cancel);
 const subtitle=undo?tr("只撤掉补记，不改原本的计时。","Only removes the extra time. Keeps the original timer."):
   tr("仅补记你确实持续专注的部分。不会增加番茄数，也不会改变原目标。","Only add time when you really continued working. It does not change the goal or round count.");
 s.append(node("h2",title),node("p",tr("原计时到点：","Original finish: ")+dtime(cap).replace("T"," ")),node("p",subtitle),...(undo?[]:[l]),message,bar);
 d.append(s);document.body.append(d);d.addEventListener("close",()=>d.remove());cancel.onclick=()=>d.close();
 yes.onclick=async()=>{
   yes.disabled=true;
   const end=undo?null:Date.parse(input.value+"+08:00");
   const result=await saveTail(r,end,existing?.tip);
   if(result==="saved"){if(d.open)d.close();after();return}
   if(result==="invalid"){yes.disabled=false;text(message,tr("结束须晚于到点、不能晚于现在，最多补记 90 分钟。","Choose an end after time-up, not in the future, within 90 minutes."));return}
   text(message,tr("没有确认补记。可能与别的记录冲突、已有修正，或已经开始下一轮；请关闭核对。","Extra time not confirmed. Check overlaps, adjustments or a newer timer."));
 };
 d.showModal();
}

export function pinsUi(host:HTMLElement,add:HTMLButtonElement,tr:Tr,read:()=>{ready:boolean;active:boolean;task:string;limit:number|undefined;choices:ReadonlyMap<string,string>},start:(p:Pin)=>void){
 const strip=node("div"),manage=node("details"),summary=node("summary"),list=node("div"),message=node("small");
 strip.className="pinStrip29";manage.append(summary,list);host.append(strip,manage,message);message.setAttribute("role","status");
 let items:Pin[]|undefined, stamp="",busy=false;
 const duration=(p:Pin)=>p.limit?p.limit/MINUTE+tr(" 分钟"," min"):tr("正计时","Count up");
 function paint(){
   const s=read(),active=s.ready&&!s.active,rows=(items??[]).filter(p=>s.choices.has(p.taskId));
   host.hidden=!active||!rows.length&&!items?.length&&!message.textContent;
   add.hidden=!active||!s.choices.has(s.task)||s.limit===undefined;
   add.disabled=busy||!items||items.some(p=>p.taskId===s.task&&p.limit===s.limit);
   text(add,tr("固定这项与时长","Pin task and duration"));
   text(summary,tr("管理快捷开钟","Manage quick starts"));
   const next=JSON.stringify([rows.map(p=>[p,s.choices.get(p.taskId)]),items?.map(p=>s.choices.get(p.taskId)),items,busy,nt.context.language]);
   if(next===stamp)return;
   stamp=next;
   strip.replaceChildren(...rows.map(p=>{
     const b=button(s.choices.get(p.taskId)+" · "+duration(p));b.disabled=busy;b.onclick=()=>start(p);return b
   }));
   list.replaceChildren(...(items??[]).map(p=>{
     const row=node("div"),b=button(tr("移除","Remove"));
     b.setAttribute("aria-label",tr("移除快捷开钟：","Remove quick start: ")+(s.choices.get(p.taskId)??p.taskId));
     b.disabled=busy;b.onclick=()=>void change(p,true);
     row.append(node("span",(s.choices.get(p.taskId)??tr("事项不可用","Unavailable task"))+" · "+duration(p)),b);return row
   }));
 }
 async function sync(){if(busy)return;try{items=await readPins()}catch{items=undefined}paint()}
 async function change(p:Pin,remove:boolean){
   if(!items||busy)return;
   busy=true;paint();
   try{
     const result=await setPin(p,remove,items);
     text(message,result==="saved"?"":explain(result,tr));
   }catch{text(message,tr("暂时无法写入快捷开钟。","Could not store quick starts."))}
   finally{busy=false;await sync()}
 }
 add.onclick=()=>{const s=read();if(s.ready&&!s.active&&s.limit!==undefined)void change({taskId:s.task,limit:s.limit},false)};
 return {paint,sync};
}
export function milestonesUi(root:HTMLElement,tr:Tr,read:()=>{task?:string;round?:Round}){
  const group=node("details"),summary=node("summary",tr("研究里程碑（选填）","Research milestones (optional)")),rows=node("ol"),input=node("input"),save=button(tr("记一个里程碑","Record a milestone")),reuse=button(tr("用本轮成果","Use round outcome")),message=node("p");
  group.className="milestones29";group.append(summary,rows,input,save,reuse,message);root.append(group);
  input.type="text";input.maxLength=160;input.placeholder=tr("例如：完成误差引理的证明","e.g. Completed the error lemma");input.setAttribute("aria-label",tr("里程碑内容","Milestone text"));
  message.setAttribute("role","status");
  let current="",book:Milestone[]|undefined,busy=false,seq=0;
  function paintRows(){
    save.disabled=!book||busy;reuse.disabled=busy;
    rows.replaceChildren(...[...book??[]].reverse().map(m=>{
      const li=node("li"),b=button(tr("撤回","Remove"));
      b.disabled=busy;b.onclick=async()=>{
        if(!await nt.ui.confirm(tr("撤回这条里程碑？不影响事项完成状态。","Remove this milestone? It does not change task completion.")))return;
        await change(m.id);
      };
      li.append(node("span",m.text),node("time",dtime(m.at).slice(0,10)),b);return li;
    }));
  }
  async function load(){
    const task=current,stamp=++seq;
    if(!task||busy||!group.open)return;
    try{const v=await readMilestones(task);if(stamp===seq&&current===task)book=v}
    catch{if(stamp===seq)book=undefined}
    if(stamp===seq)paintRows();
  }
  function update(){
    const r=read(),task=r.task??"";
    group.hidden=!task;reuse.hidden=!r.round?.closed||r.round.taskId!==task;
    if(current!==task){current=task;seq++;book=undefined;group.open=false;input.value="";text(message,"");paintRows()}
  }
  async function change(remove?:string){
    const task=current;
    if(!book||!task||busy)return;
    busy=true;paintRows();
    try{
      const result=remove?await dropMilestone(task,remove,book):await addMilestone(task,input.value,book);
      if(current!==task)return;
      if(result==="saved"&&!remove)input.value="";
      text(message,result==="saved"?tr("已保存；不改变事项或分段的完成状态。","Saved. Task and segment completion are unchanged."):explain(result,tr));
    }catch{if(current===task)text(message,tr("里程碑暂不可写。","Milestones unavailable."))}
    finally{busy=false;await load()}
  }
  group.ontoggle=()=>{if(group.open)void load()};
  save.onclick=()=>void change();
  input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229){e.preventDefault();void change()}};
  reuse.onclick=async()=>{
    const r=read(),task=current;
    if(!r.round?.closed||r.round.taskId!==task)return;
    try{
      const result=await readRoundOutcomes([r.round]);if(current!==task||read().round?.id!==r.round.id)return;
      const out=result.rows.get(r.round.id);
      if(out)input.value=out.text;else text(message,tr("本轮还没记录成果。","No outcome was recorded for this round."));
    }catch{if(current===task)text(message,tr("成果没读到。","Outcome unavailable."))}
  };
  paintRows();
  return {update,load};
}
export function adaptiveSetting(host:HTMLElement,tr:Tr,onChange:(on:boolean)=>void){
  const setting=button(tr("按实际时间建议休息","Suggest breaks from actual focus time")),status=node("small");setting.className="adaptive29";setting.setAttribute("role","switch");setting.setAttribute("aria-checked","false");
  setting.setAttribute("aria-label",tr("按实际专注时间建议休息（不自动开始）","Suggest a break from actual focus time (never auto-starts)"));
  host.append(setting,status);status.setAttribute("role","status");
  let prior=false,busy=false;setting.disabled=true;
  const load=async()=>{if(busy)return;try{
    prior=await readRestSetting();setting.setAttribute("aria-checked",String(prior));
    status.hidden=!status.textContent;onChange(prior);setting.disabled=false
  }catch{setting.disabled=true}};
  setting.onclick=async()=>{
    if(busy)return;busy=true;setting.disabled=true;
    try{const result=await setRestSetting(prior,!prior);text(status,result==="saved"?"":explain(result,tr))}
    finally{busy=false;await load()}
  };
  void load();
  return {load};
}
