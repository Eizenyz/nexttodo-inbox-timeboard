import {DAY,midnight,view} from "./focus";
import {setRoundExclusion,type ExclusionRow} from "./focus-exclusion";

type Tr=(zh:string,en:string)=>string;
const fmt=(t:number)=>new Date(t+8*3600_000).toISOString().slice(5,16).replace("T"," ");
const overlapsDay=(r:ExclusionRow,d:string)=>{
  const base=midnight(d),end=base+DAY,spans=r.round.runs;
  return spans.some((a,i)=>i%2===0&&a<end&&spans[i+1]>base&&spans[i+1]>a);
};
export function installExclusion(root:HTMLDetailsElement,tr:Tr,read:()=>{day:string;rows:ExclusionRow[];ready:boolean;available:boolean;activeFinished?:boolean;title:(id:string)=>string},refresh:()=>Promise<void>){
  const label=document.createElement("summary"), list=document.createElement("div"), hint=document.createElement("p"), status=document.createElement("p");
  root.classList.add("researchArchiveActions");hint.className="archiveHint";status.className="archiveStatus";status.setAttribute("role","status");status.hidden=true;
  root.replaceChildren(label,hint,list,status);
  let stamp="",busy=false,uncertain:string|undefined;
  function statusText(msg:string){status.textContent=msg;status.hidden=!msg}
  async function change(r:ExclusionRow){
    if(busy||!read().ready||uncertain)return;
    busy=true;statusText("");paint();
    const exclude=r.state==="included";
    try{
      const result=await setRoundExclusion(r.round,exclude,r.tip);
      if(result.kind==="unconfirmed")uncertain=result.tip??"?";
      await refresh();
      statusText(result.kind==="saved"?
        exclude?tr("已排除这整轮。原始计时未改，可在这里恢复。","Excluded the whole round. Raw timing is intact; restore here."):
          tr("已恢复；仍按去重规则重新统计。","Restored; overlaps still count once."):
        result.kind==="ineligible"?tr("这轮仍在计时器里、尚未归档或无法唯一核对，未改动。","This round is current, unarchived, or ambiguous. Nothing changed."):
        result.kind==="stale"?tr("记录已有更新，未覆盖。请核对。","A newer state exists. Nothing overwritten; check again."):
        result.kind==="unavailable"?tr("有关记录读不到，未确认改动；原始计时不变。","Relevant data unavailable; no confirmed change. Raw timing is intact."):
        tr("未确认，请点「重新核对」。不会自动重试。","Unconfirmed. Check again; no automatic retry."));
    }finally{busy=false;paint()}
  }
  function paint(){
    const s=read(),ofDay=s.rows.filter(r=>overlapsDay(r,s.day));
    const rows=[...ofDay.filter(r=>r.state==="excluded"),...ofDay.filter(r=>r.state!=="excluded")];
    root.hidden=!s.ready||!rows.length&&!s.activeFinished&&!uncertain;
    if(root.hidden)return;
    const latest=JSON.stringify([root.open,rows.map(r=>[r.round.id,r.tip,r.state,s.title(r.round.folderId?"folder:"+r.round.folderId:r.round.taskId)]),s.day,s.available,busy,uncertain,s.activeFinished,nt.context.language]);
    if(stamp===latest)return;
    stamp=latest;label.textContent=tr("误计时 · 排除与恢复","Mis-timed rounds · exclude/restore");
    hint.textContent=tr("排除影响整轮（包括跨日），只改统计和 CSV。原始计时不会删除。","Exclude the whole round, including across midnight. Only totals and CSV change; raw timing is kept.")
      +(s.activeFinished?tr(" 计时器里的最后一轮开始下一轮后才归档。"," The last timer round is archived when you start the next one."):"");
    if(!root.open)return;
    list.replaceChildren();
    if(!s.available)list.append(tr("部分状态未能核对；未确认排除的时段仍保留。","Some decisions are unavailable. Unconfirmed exclusions remain included."));
    for(const r of rows){
      const row=document.createElement("div");row.className="archiveRow";row.dataset.state=r.state;row.dataset.round=r.round.id;
      const info=document.createElement("div"),title=document.createElement("strong"),time=document.createElement("small"),button=document.createElement("button");
      title.textContent=s.title(r.round.folderId?"folder:"+r.round.folderId:r.round.taskId);
      const duration=view(r.round,r.round.runs.at(-1)!).elapsed;
      const m=Math.floor(duration/60_000),seconds=Math.floor(duration/1000)%60;
      time.textContent=fmt(r.round.runs[0])+"–"+fmt(r.round.runs.at(-1)!)+" · "+(m?m+tr(" 分"," min"):"")+(seconds?seconds+tr(" 秒"," s"):!m?tr("不足 1 秒","<1 s"):"")+
        (r.state==="excluded"?tr(" · 已排除"," · Excluded"):r.state==="unavailable"?tr(" · 待核对"," · Needs review"):"");
      time.title=tr("两端是首末时间，专注时长不含暂停。","Endpoints span the full round; focused time excludes pauses.");
      info.append(title,time);row.append(info);
      if(r.state!=="unavailable"){
        button.type="button";button.dataset.exclude=r.state==="included"?"true":"false";
        button.textContent=r.state==="included"?tr("排除整轮","Exclude round"):tr("恢复计入","Restore");
        button.disabled=busy||!!uncertain;
        button.onclick=()=>void change(r);row.append(button);
      }
      list.append(row);
    }
    if(uncertain){
      const b=document.createElement("button");b.type="button";b.textContent=tr("重新核对","Check again");b.disabled=busy;
      b.onclick=async()=>{
        if(busy)return;
        busy=true;paint();try{await refresh();uncertain=undefined;statusText(tr("已重新读取，请检查轮次状态。未自动重试。","Read again. Check the round status; no automatic retry."))}finally{busy=false;paint()}
      };
      list.append(b);
    }
  }
  root.ontoggle=paint;
  return {paint};
}