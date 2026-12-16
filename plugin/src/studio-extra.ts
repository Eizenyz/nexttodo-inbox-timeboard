import {type Board,esc,tr} from "./data";
import {projectFolderUsage} from "./focus-folders";
import type {Config} from "./studio-data";
import type {DayStat,LedgerRound} from "./ledger";
import {MINUTE} from "./focus";
import {insights24} from "./analysis24";
import {verifiedSet,reasons} from "./review24";
import "./analysis24.css";
const $=(id:string)=>document.getElementById(id)!;
const field=(id:string)=>$(id) as HTMLInputElement;
const caps="flow24:project:";
const minutes=(t:number)=>Math.round(t/MINUTE);
const labels=["未分类","重要且紧急","重要不紧急","紧急不重要","不重要不紧急"];
const fieldName=(n:number)=>nt.context.language==="en"?["Unsorted","Do","Plan","Delegate","Review"][n]:labels[n];
export function studioExtra(update:()=>void,start:(id:string)=>void){
 $("metrics21").insertAdjacentHTML("afterend",`<section id="flowStats24"></section>
 <details class="lab24"><summary>${tr("专注时段分布 · 中断与自评","Patterns and pauses")}</summary>
 <div class="scroll24"><div id="hours24"></div></div><p id="pause24"></p>
 <p>${tr("北京时间，色深表示累计分钟。暂停按开始日统计已恢复的间隔，冲突记录不推定中断。时长不代表效率。","Beijing time. Darker means more time, not higher efficiency.")}</p></details>
 <details class="lab24"><summary>${tr("按需分析 · Codex","Ask Codex")}</summary><p>${tr("下方只含汇总数字，不含任务标题和笔记。全选复制给 Codex，或运行配套分析脚本。","Only aggregate figures. Copy into Codex.")}</p><textarea id="brief24" readonly rows="6"></textarea><button id="select24">${tr("全选分析材料","Select")}</button></details>`);
 $("projects21").after(makePanel("project24"));
 $("project24").innerHTML=`<summary>${tr("项目总预算 · 包含子文件夹","Project budgets incl. subfolders")}</summary>
 <select aria-label="项目" id="projectId24"></select>
 <div class="projectEdit24"><input type="number" min="0" max="6000000" placeholder="${tr("预算分钟","Minutes")}" id="projectMinutes24"><button id="projectSave24">${tr("保存预算","Save")}</button></div><p id="projectStatus24" role="status"></p><div id="projectList24"></div>`;
 $("other21").after(makePanel("board24"));
 $("board24").innerHTML=`<summary>${tr("四象限看板 · 全部未完成事项","Prioritize open tasks")}</summary>
 <p>${tr("拖动卡片或用下拉框修改象限。开始专注前会先选中事项。","Drag a card or use its selector. Select before starting.")}</p>
 <p role="status" id="boardMsg24"></p><div id="matrix24"></div>`;
 function makePanel(id:string){const e=document.createElement("details");e.className="lab24";e.id=id;return e}
 let board:Board,configs:Map<string,Config>,extras:Map<string,number>,totals:Map<string,{ms:number;rounds:number}>;
 let budgetDays:DayStat[]=[];
 const selector=$("projectId24") as HTMLSelectElement;
 const pName=(id:string)=>board.path(id==="root"?null:id);
 function projects(){
   const usage=projectFolderUsage(budgetDays,board);
   const selected=selector.value;
   selector.innerHTML=["root",...board.folders.keys()].map(id=>'<option value="'+esc(id)+'">'+esc(pName(id))+'</option>').join("");
   if(selected&&[...selector.options].some(o=>o.value===selected))selector.value=selected;
   const show=()=>{
     const id=selector.value;
     field("projectMinutes24").value=String(extras.get(caps+id)||"");
     const ids=["root",...board.folders.keys()].filter(x=>x===id||extras.get(caps+x));
     $("projectList24").innerHTML=ids.map(k=>{
       const used=usage.get(k)??0,b=extras.get(caps+k)??0;
       const label=!b?tr("未设预算","No budget"):tr("预算 ","Budget ")+b+" min · "+(used>b*MINUTE?tr("超出 ","Over "):tr("剩余 ","Left "))+minutes(Math.abs(used-b*MINUTE))+" min";
       return '<div class="line21"><span>'+esc(pName(k))+'</span><b>'+minutes(used)+' min · '+label+'</b>'+(b?'<div class="bar21"><i style="width:'+Math.min(100,used*100/(b*MINUTE))+'%"></i></div>':"")+'</div>';
     }).join("");
   };
   selector.onchange=show;show();
 }
 $("projectSave24").onclick=async()=>{
   const input=field("projectMinutes24"),n=Number(input.value),key=caps+selector.value;
   if(!input.validity.valid||!Number.isInteger(n))return input.reportValidity();
   const btn=field("projectSave24");btn.disabled=true;
   try{
     if(((await nt.storage.get(key))??0)!==(extras.get(key)??0))throw Error();
     await verifiedSet(key,n);extras.set(key,n);projects();$("projectStatus24").textContent=tr("已保存","Saved");
   }catch{$("projectStatus24").textContent=tr("未确认，请刷新核对","Refresh to check")}
   finally{btn.disabled=false}
 };
 let drag="",busy=false;
 async function assign(id:string,q:number){
   if(busy||!board.tasks.has(id)||!Number.isInteger(q)||q<0||q>4)return;
   const old=configs.get(id)??{minutes:0,q:0};
   if(old.q===q)return;
   busy=true;
   try{
     const key="studio:task:v1:"+id,value={...old,q};
     const match=(v:unknown,c:Config)=>{const raw=v as Config|undefined;return (raw?.q??0)===c.q&&(raw?.minutes??0)===c.minutes&&(raw?.rounds??0)===(c.rounds??0)};
     if(!match(await nt.storage.get(key),old))throw Error();
     try{await nt.storage.set(key,value)}catch{}
     if(!match(await nt.storage.get(key),value))throw Error();
     configs.set(id,value);$("boardMsg24").textContent=tr("已调整象限","Moved");
   }catch{$("boardMsg24").textContent=tr("未确认修改，请刷新","Refresh to verify")}
   finally{busy=false;update()}
 }
 function matrix(){
   const root=$("matrix24");
   root.innerHTML=[1,2,3,4,0].map(q=>'<section data-col="'+q+'"><b>'+fieldName(q)+'</b></section>').join("");
   for(const t of board.tasks.values()){
     const col=configs.get(t.id)?.q??0;
     const card=document.createElement("article");card.draggable=true;
     card.innerHTML='<strong>⠿ '+esc(t.title)+'</strong><small>'+esc(board.path(t.folder_id))+" · "+minutes(totals.get(t.id)?.ms??0)+' min</small><select aria-label="'+esc(t.title)+'">'+labels.map((_,j)=>'<option value="'+j+'">'+fieldName(j)+'</option>').join("")+'</select><button type="button">'+tr("去专注","Focus")+'</button>';
     const s=card.querySelector("select")!;s.value=String(col);
     s.onchange=()=>void assign(t.id,+s.value);
     card.ondragstart=e=>{drag=t.id;e.dataTransfer?.setData("text/plain","focus-card")};
     card.ondragend=()=>{drag=""};
     const go=card.querySelector("button")!;
     if(t.status!=="ready"||board.pending(t.id)){go.disabled=true;go.textContent=tr("等待","Waiting")}
     go.onclick=()=>start(t.id);
     root.querySelector('[data-col="'+col+'"]')!.append(card);
   }
   for(const zone of root.querySelectorAll<HTMLElement>('section')){
     zone.ondragover=e=>{if(drag)e.preventDefault()};
     zone.ondrop=e=>{e.preventDefault();if(drag)void assign(drag,Number(zone.dataset.col));drag=""};
   }
 }
 $("select24").onclick=()=>{const t=$("brief24") as HTMLTextAreaElement;t.focus();t.select()};
 return {
   async read(keys:string[]){
     const rows=new Map<string,number>();
     const subset=keys.filter(k=>/^flow24:(score|pause|project):/.test(k));
     for(let i=0;i<subset.length;i+=16)await Promise.all(subset.slice(i,i+16).map(async k=>{const v=await nt.storage.get(k);if(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0)rows.set(k,v)}));
     return rows;
   },
   bind(b:Board,c:Map<string,Config>,e:Map<string,number>){board=b;configs=c;extras=e},
   draw(days:DayStat[],records:LedgerRound[],scope:string,now:number,counts:typeof totals,quad:number[],partial:boolean,allBudgetDays:DayStat[]){
     totals=counts;budgetDays=allBudgetDays;projects();matrix();
     const r=insights24(days,records,scope,now,extras);
     const peak=Math.max(...r.grid,0),i=r.grid.indexOf(peak),weekday=nt.context.language==="en"?["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]:["周一","周二","周三","周四","周五","周六","周日"];
     const slot=(k:number)=>weekday[Math.floor(k/24)]+" "+String(k%24).padStart(2,"0")+":00";
     const metric=(label:string,n:string)=>'<div><small>'+label+'</small><b>'+n+'</b></div>';
     $("flowStats24").innerHTML=metric(tr("等效 25 分钟","25-min units"),String(r.equiv))+metric(tr("平均连续","Avg. run"),minutes(r.mean)+" min")+metric(tr("最长连续","Longest"),minutes(r.longest)+" min")+metric(tr("暂停后恢复","Resumed"),String(r.interrupt));
     const box=$("hours24");
     box.innerHTML='<span></span>'+Array.from({length:24},(_,i)=>'<span>'+String(i).padStart(2,"0")+'</span>').join("")+r.grid.map((t,j)=>(j%24?"":'<b>'+weekday[Math.floor(j/24)]+'</b>')+'<i title="'+slot(j)+' · '+minutes(t)+' min" style="--amount:'+(t?14+86*t/peak:0)+'%"></i>').join("");
     const why=r.causes.map((n,i)=>n?reasons[i]+" × "+n:"").filter(Boolean).join(" · ");
     $("pause24").textContent=(peak?tr("投入最多 ","Most time ")+slot(i)+" · "+minutes(peak)+" min · ":"")+tr("暂停共 ","Paused ")+minutes(r.pause)+" min · "+tr("自评 ","Rating ")+(r.ratings?r.rating.toFixed(1)+"/5 ("+r.ratings+")":"—")+" "+why;
     const ranges=days.filter(d=>d.day.startsWith(scope)&&d.ms);
     const report={scope,partial,minutes:minutes(r.grid.reduce((a,b)=>a+b,0)),days:ranges.length,verified:ranges.reduce((s,d)=>s+d.full,0),equivalent25:r.equiv,quadrants_minutes:quad.map(minutes),peak:peak?slot(i):null,pauseCount:r.interrupt,pauseMinutes:minutes(r.pause),reasons:why,averageRunMinutes:minutes(r.mean),longestRunMinutes:minutes(r.longest),ratingCount:r.ratings,averageRating:r.rating};
     ($("brief24") as HTMLTextAreaElement).value="请用中文分析下列专注统计。四象限顺序为未分配、重要紧急、重要不紧急、紧急不重要、不重要不紧急。只据数据解释，投入不等于产出；指出缺失和样本偏差，给一个可验证的下次安排建议，不修改日程。\n"+JSON.stringify(report,null,2);
   }
 };
}

