import type {Round,Target} from "./focus";
import {bjDay,midnight,DAY,MINUTE} from "./focus";
import {minutes} from "./data";
import {addFollowup,defaultSlot,resumeNote,type Offered} from "./focus-next-block";
import {writeCorrection,type CorrectionRow} from "./focus-correction";

type Tr=(a:string,b:string)=>string;
const make=<K extends keyof HTMLElementTagNameMap>(k:K,t="")=>{const e=document.createElement(k);e.textContent=t;return e};
const btn=(s:string)=>{const b=make("button",s);b.type="button";return b};
function sheet(title:string,tr:Tr){
  const d=make("dialog"), box=make("section"), header=make("div"), h=make("h2",title), close=btn("×"), status=make("p");
  header.className="journalHead";header.append(h,close);box.append(header);d.append(box);d.className="focusSheet28";
  d.setAttribute("aria-label",title);close.setAttribute("aria-label",tr("关闭","Close"));close.className="square";
  status.setAttribute("role","status");close.onclick=()=>d.close();d.addEventListener("close",()=>d.remove());
  return {d,box,status,open(){document.body.append(d);d.showModal()}};
}
const label=(caption:string,input:HTMLInputElement)=>{const n=make("label");n.append(make("span",caption),input);return n};
const range=(o:Offered)=>o.target.stage?.from+"–"+o.target.stage?.to+" · "+o.title;
export function pickBlock(options:readonly Offered[],tr:Tr,start:(t:Target)=>void){
  if(options.length===1){start(options[0].target);return}
  if(!options.length)return;
  const s=sheet(tr("选择现在要做的时段","Choose a current block"),tr), list=make("div");
  list.className="buttons28";
  for(const o of options){const b=btn(range(o));b.onclick=()=>{s.d.close();start(o.target)};list.append(b)}
  s.box.append(list);s.open();
}
export const offeredLabel=(options:readonly Offered[],tr:Tr)=>options.length===1?tr("开始这段 · ","Start this block · ")+range(options[0]):
  tr("现在有 "+options.length+" 个排程段，选一段开始","Choose from "+options.length+" current blocks");
export function followupSheet(round:Round,title:string,tr:Tr,onSaved:()=>void){
  const s=sheet(tr("给同一事项再排一段","Add another block to this task"),tr), hint=make("p",tr("正在读取接续线索…","Checking the next step…"));
  const day=make("input"),start=make("input"),end=make("input"),save=btn(tr("新增时段","Add block"));
  const stageEnd=round.stage?midnight(round.stage.day)+minutes(round.stage.to)*MINUTE:0;
  const v=defaultSlot(Math.max(Date.now(),stageEnd||0));
  day.type="date";day.value=v.day;day.min=bjDay(Date.now());day.max="2099-12-31";
  start.type=end.type="time";start.value=v.from;end.value=v.to;save.className="primary";
  const fields=make("div");fields.className="fields28";
  fields.append(label(tr("日期（北京时间）","Date (Beijing time)"),day),label(tr("开始","Starts"),start),label(tr("结束","Ends"),end));
  s.box.append(make("p",title),hint,fields,make("p",tr("只新增插件排程段，不改原事项、旧计划或专注记录。","Adds a plugin block only. It leaves the task, previous plans and focus history intact.")),s.status,save);
  save.onclick=async()=>{
    save.disabled=true;
    const result=await addFollowup(round,{day:day.value,from:start.value,to:end.value});
    if(result==="saved"){s.d.close();onSaved();return}
    if(!s.d.open)return;
    if(result==="unconfirmed"){
      s.status.textContent=tr("没能确认保存。先到排程核对，不要重复新增。","Save not confirmed. Check the planner before adding it again.");
      return;
    }
    save.disabled=false;s.status.textContent=result==="ineligible"?tr("选一个未来时段，且结束晚于开始。","Choose a future block whose end is after its start."):
      result==="stale"?tr("事项已不可排程，或这个时间与原有段重叠。","The task is no longer schedulable or this overlaps an existing block."):
      tr("没能读取排程。请关闭后再核对。","Planner unavailable. Close and check again.");
  };
  s.open();
  void resumeNote(round.taskId).then(text=>{if(s.d.open)hint.textContent=text?tr("下次从这里继续：","Next step: ")+text:
    tr("该事项没有可读取的接续线索。若之后补上，新时段也会沿用。","No readable next step. Any next step you save later stays linked to the task.")});
}
const dateTime=(t:number)=>new Date(t+8*3600_000).toISOString().slice(0,19);
export function correctionSheet(row:CorrectionRow,title:string,tr:Tr,onSaved:()=>void){
  const r=row.raw,last=r.runs.at(-1)!,s=sheet(tr("修正计入的结束时间","Adjust the counted end"),tr);
  const input=make("input"),save=btn(tr("保存修正","Save correction")),undo=btn(tr("恢复原时段","Restore the original"));
  input.type="datetime-local";input.step="1";input.value=dateTime(row.end??last);
  input.min=dateTime(r.runs[0]+1000);input.max=dateTime(last);
  save.className="primary";undo.hidden=row.end===undefined;
  const actions=make("div");actions.className="buttons28";actions.append(save,undo);
  s.box.append(make("p",title),make("p",tr("原始结束：","Original end: ")+dateTime(last).replace("T"," ")),
    label(tr("只计到（北京时间）","Count through (Beijing time)"),input),
    make("p",tr("只截掉此后的有效专注，原始记录、暂停和备注不变。可恢复。","Only later focus time is excluded. Keeps the original, pauses and notes. Reversible.")),s.status,actions);
  const submit=async(reset:boolean)=>{
    save.disabled=undo.disabled=true;
    const end=reset?null:Date.parse(input.value+"+08:00");
    const result=await writeCorrection(r,end,row.tip);
    if(result==="saved"){s.d.close();onSaved();return}
    if(!s.d.open)return;
    if(result==="ineligible"){s.status.textContent=tr("时间须在原开始与原结束之间，并保留一段专注。","Choose a time between the start and original end that retains some focus.");save.disabled=undo.disabled=false;return}
    s.status.textContent=tr("未确认修正；请先关闭并重新核对。","Correction not confirmed. Close and check again.");
  };
  save.onclick=()=>void submit(false);undo.onclick=()=>void submit(true);
  s.open();
}
export function correctionOnDay(r:Round,d:string){
  const base=midnight(d);
  return r.runs[0]<base+DAY&&r.runs.at(-1)!>base;
}
