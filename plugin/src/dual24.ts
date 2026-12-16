import {dayIntervals,tr,type Board} from "./data";
import {focusOwnerNames} from "./focus-folders";
import {focused,segmentButton,inspectTimeline,type SpanEvent} from "./timeline25";
import {midnight,MINUTE} from "./focus";
import type {Plans} from "./meta";
import type {DayStat} from "./ledger";
import {compare24,type Block} from "./analysis24";
import {savedPlan,snapshotKey} from "./plan-snapshot";
import "./analysis24.css";

export function dualTimeline(){
 const group=document.createElement("details"),summary=document.createElement("summary"),box=document.createElement("section");
 group.id="dual25Group";summary.textContent=tr("执行对照 · 计划与实际时间轴","Plan and actual timelines");group.append(summary,box);
 document.getElementById("planComparison")!.after(group);
 box.id="dual24";
 box.innerHTML='<header><h2>'+tr("执行对照","Time alignment")+'</h2><button type="button"></button></header><small role="status"></small><div></div><aside></aside>';
 const btn=box.querySelector("button")!,msg=box.querySelector("small")!,content=box.querySelector("div")!;
 const detail=inspectTimeline(box.querySelector("aside")!,content);
 let day="",live:Block[]=[],saved:Block[]|undefined,use=false,ready=false,writing=false,seq=0;
 let args:Parameters<typeof paint>|undefined;

 const re=()=>{if(args)paint(...args)};
 async function load(d:string){
   const rev=++seq;
   try{
     const raw=await savedPlan(d);if(rev!==seq)return;
     saved=raw??undefined;ready=true;use=!!saved;
   }catch{if(rev!==seq)return;msg.textContent=tr("快照读取失败","Snapshot unavailable")}
   re();
 }
 btn.onclick=async()=>{
   if(saved){use=!use;re();return}
   if(!ready||!live.length||writing)return;
   const d=day,k=snapshotKey(d),rows=live;
   writing=true;btn.disabled=true;
   try{
     if(await nt.storage.get(k)==null)await nt.storage.set(k,rows);
     if(day===d){await load(d);window.dispatchEvent(new Event("plan-snapshot28"))}
   }catch{if(day===d){msg.dataset.error="1";msg.textContent=tr("未确认保存，请切换日期再核对","Check snapshot by reopening day")}}
   finally{writing=false;re()}
 };
 function paint(s:DayStat|undefined,d:string,exact:boolean,board:Board|undefined,p:Plans|undefined,missing:number){
   args=[s,d,exact,board,p,missing];
   if(day!==d){day=d;ready=false;saved=undefined;use=false;delete msg.dataset.error;msg.textContent="";void load(d)}
   const t=midnight(day);
   live=board&&p&&!missing?dayIntervals(board.tasks.values(),d,p).filter(r=>r.start>=0&&r.end<=1440&&r.start<r.end).map(r=>({taskId:r.t.id,a:t+r.start*MINUTE,b:t+r.end*MINUTE})):[];
   btn.disabled=!ready||writing||(!saved&&!live.length);
   btn.textContent=saved?(use?tr("切换到当前计划","Show current"):tr("查看快照","Show snapshot")):tr("保存当日快照","Freeze plan");
   const snap=use&&saved;
   if(ready&&!writing&&msg.dataset.error!=="1")msg.textContent=snap?tr("下方按已保存的快照核对，上方为当前计划。","Below: snapshot. Above: current plan."):tr("当前可见计划 · 按事项核对","Current plan by task");
   if(!s||!exact||(!snap&&(!board||!p||missing))){last="";content.textContent=tr("记录不完整，暂不比较","Incomplete data");detail.update(t,[],new Map());return}
   const plans=snap||live,c=compare24(s,plans);
   const names=board?focusOwnerNames(board,undefined,tr):new Map<string,string>();
   const planned:SpanEvent[]=plans.map((x,i)=>({...x,key:"plan:"+x.taskId+":"+x.a+":"+x.b+":"+i,lane:snap?"snapshot":"plan"}));
   const actual=s.spans.map(focused);
   const rail=(caption:string,items:SpanEvent[])=>'<div class="track24"><span>'+caption+'</span><div>'+items.map(x=>
     segmentButton(x,t,names,"range24"+(x.conflict?" unassigned25":""))).join("")+'</div></div>';
   const labels=nt.context.language==="en"?["Matched","Other","Unknown","Outside","No log"]:["按原任务","做了别项","未归属","计划外","计划无记录"];
   const fmt=(ms:number)=>ms>0&&ms<MINUTE?"&lt;1":String(Math.floor(ms/MINUTE));
   const html=rail(snap?tr("快照","Fixed"):tr("计划","Plan"),planned)+rail(tr("实际","Actual"),actual)+'<div class="ticks24">00<span>06</span><span>12</span><span>18</span>24</div><div class="match24">'+Object.values(c).map((v,i)=>'<span>'+labels[i]+' <b>'+fmt(v)+'</b></span>').join("")+'</div><small>'+tr("单位为分钟。比较事项 ID；自由专注、只关联文件夹及争议时段在计划内单列。快照只存一次，不随改期变化。","Minutes by task ID. Free time and folder-only time do not match a task plan. A saved plan is fixed.")+'</small>';
   if(content.dataset.day!==d||last!==html){content.innerHTML=html;content.dataset.day=d;last=html}
   detail.update(t,[...planned,...actual],names);
 }
 let last="";
 return paint;
}
