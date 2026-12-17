import {studioExtra} from "./studio-extra";
import {bjDay,midnight,MINUTE,checkedHistory,readHead} from "./focus";
import {readManual} from "./focus-backfill";
import {applyExclusions,readExclusions} from "./focus-exclusion";
import {readCorrections,projectCorrections} from "./focus-correction";
import {focusFolderChoices,projectFolderUsage} from "./focus-folders";
import {activeSpans,type LedgerRound} from "./ledger";
import {Board,esc,tr} from "./data";
import {aggregate,rangeTotals,heat,type Config} from "./studio-data";
import "./studio.css";

const goalKey="studio:goal:v1",prefix="studio:task:v1:";
const el=(id:string)=>document.getElementById(id)!;
const select=(id:string)=>el(id) as HTMLSelectElement;
const input=(id:string)=>el(id) as HTMLInputElement;
const pad=(v:number)=>String(v).padStart(2,"0");
function fmt(ms:number){
 const m=Math.floor(ms/MINUTE);
 return ms>0&&!m?"<1 min":(m>=60?Math.floor(m/60)+" h ":"")+(m%60||!m?m%60+" min":"");
}
function bar(value:number,limit:number){
 return '<div class="bar21"><i style="width:'+Math.min(100,100*value/Math.max(1,limit))+'%"></i></div>';
}
function valid(x:unknown):x is Config{
 const a=x as Config;
 return !!a&&(a.rounds===undefined||Number.isInteger(a.rounds)&&a.rounds>=0&&a.rounds<=9999)&&Number.isInteger(a.q)&&a.q>=0&&a.q<=4&&Number.isInteger(a.minutes)&&a.minutes>=0&&a.minutes<=600000;
}
const validGoal=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=1&&n<=48;
const list=(s:string[])=>s.map((label,i)=>'<option value="'+i+'">'+label+'</option>').join("");
export function installStudio(pick:(d:string)=>void,start:(id:string)=>boolean){
 const cn=nt.context.language!=="en";
 const qNames=cn?["未分类","重要且紧急","重要不紧急","紧急不重要","不重要不紧急"]:["Unclassified","Important & urgent","Important, not urgent","Urgent, not important","Neither"];
 const modal=document.createElement("dialog");
 modal.id="studio21";modal.setAttribute("aria-labelledby","studioTitle");
 const option=(v:string,t:string)=>'<option value="'+v+'">'+esc(t)+'</option>';
 modal.innerHTML=`
 <header><h2 id="studioTitle">${tr("专注分析","Focus insights")}</h2><button id="close21" aria-label="${tr("关闭","Close")}">×</button></header>
 <div class="scope21"><input id="day21" aria-label="${tr("参考日期","Date")}" type="date" min="1900-01-01" max="2099-12-31"><select id="range21" aria-label="${tr("统计范围","Period")}">${list(cn?["单日","整月","全年"]:["Day","Month","Year"])}</select><button id="refresh21">${tr("刷新","Refresh")}</button><span id="stamp21"></span></div>
 <p id="status21" role="status"></p>
 <div id="view21" hidden>
 <div id="metrics21"></div>
 <div class="goalForm21"><label>${tr("每日目标","Daily goal")} <input id="n21" type="number" min="1" max="48" step="1"></label> ${tr("轮","rounds")} <button id="saveGoal21">${tr("保存目标","Save goal")}</button><span id="goalMsg21" role="status"></span></div>
 <p>${tr("每个无冲突且计满的倒计时算一轮。正计时、提前结束和补记只累计时间，不增加轮数。","One verified countdown = one round. Other sessions count time only.")}</p>
 <h3>${tr("项目投入 · 含子文件夹","Project time incl. subfolders")}</h3>
 <p>${tr("按当前文件夹路径汇总。事项改归属或调整象限会改变历史分组。","Current folders and quadrants apply across history.")}</p>
 <div id="projects21"></div>
 <h3>${tr("事项预算","Task budgets")}</h3>
 <div class="task21"><select id="task21" aria-label="${tr("选择事项","Task")}"></select>
 <label>${tr("总预算（分钟）","Budget (min)")}<input type="number" id="budget21" min="0" max="600000" step="1" placeholder="${tr("留空取消","Clear")}"></label>
 <label>${tr("预估轮数（选填）","Rounds")}<input id="roundBudget24" min="0" max="9999" type="number" placeholder="—"></label><label>${tr("重要与紧急","Quadrant")}<select id="q21">${list(qNames)}</select></label><button id="saveTask21">${tr("保存","Save")}</button></div>
 <p id="taskMsg21" role="status"></p><div id="cost21"></div>
 <p>${tr("总预算与全部可读历史比较，超出仍按实际显示。预算不会修改截止日期。","Lifetime budget vs all readable time. Deadlines are unchanged.")}</p>
 <details id="breakdown21"><summary>${tr("全部事项 · 累计时间与番茄数","All task totals")}</summary><div id="all21"></div><p>${tr("已设预算的进度条按预算显示，其余以用时最长的事项为参照。","Bars use budgets when set, otherwise the longest recorded task.")}</p></details>
 <h3>${tr("四象限 · 时间分配","Quadrants")}</h3><div id="quadrants21"></div><p id="other21"></p>
 <h3 id="year21"></h3><p>${tr("每天一格，周一在上。由浅到深为有记录、30、60、120 分钟以上。点格子回看当天。","Monday first. Levels start at >0, 30, 60, 120 min. Select a date to open.")}</p>
 <div id="heatScroll21"><div id="heat21"></div></div>
 <div id="trend21"></div>
 </div>`;
 document.body.append(modal);
 const root=el("goal21");
 const extra=studioExtra(()=>{show();cost()},id=>{
   if(start(id))modal.close();
   else el("boardMsg24").textContent=tr("请先结束当前轮次或刷新事项。","Finish your timer or refresh first.");
 });
 let goal=4,goalOK=false,rev=0,loading=false,saving=false;
 let pickTask="",preferred="",snapshot=0,records:LedgerRound[]=[],project=new Map<string,string>(),titles=new Map<string,string>(),folderNames=new Map<string,string>(),projectBoard:Board|undefined;
 let configs=new Map<string,Config>(),data:ReturnType<typeof aggregate>|undefined,year=0;
 let lastDay="",daily=-1,wasPartial=false;
 const name=(id:string)=>id.startsWith("folder:")?folderNames.get(id.slice(7))??tr("文件夹不可用","Folder unavailable"):id==="free"?tr("自由专注","Free"):titles.get(id)??tr("不可见事项","Unavailable");
 const folder=(id:string)=>id==="free"||id.startsWith("folder:")?name(id):project.get(id)??tr("不可见事项","Unavailable");
 const set=(id:string,value:string)=>{el(id).textContent=value};
 const panel=(id:string,h:string)=>{el(id).innerHTML=h};
 function showGoal(){
   set("dailyCount21",(wasPartial?tr("已读 ","Partial "):"")+(daily<0?"—":daily)+" / "+(goalOK?goal:"—")+tr(" 轮"," rounds"));
   const fill=goalOK&&daily>0?Math.min(1,daily/goal):0;
   el("dailyFill21").style.width=fill*100+"%";
   set("gardenRatio",goalOK&&daily>=0&&!wasPartial?Math.round(100*daily/goal)+"%":"—");
   root.style.setProperty("--goal",String(goalOK&&goal<=16?goal:1));
 }
 let readGoalRev=0;
 async function readGoal(){
   const r=++readGoalRev;
   try{
     const saved=await nt.storage.get(goalKey);
     if(r!==readGoalRev)return;
     goalOK=saved==null||validGoal(saved);
     if(goalOK)goal=validGoal(saved)?saved:4;
   }catch{if(r===readGoalRev)goalOK=false}
   showGoal();
 }
 function dailyGoal(day:string,n:number,partial:boolean){
   if(day===lastDay&&n===daily&&partial===wasPartial)return;
   lastDay=day;daily=n;wasPartial=partial;showGoal();
 }
 function cost(){
   const id=select("task21").value;
   const c=configs.get(id);
   const used=data?.counts.get(id);
   input("budget21").value=c?.minutes?String(c.minutes):"";
   select("q21").value=String(c?.q??0);
   input("roundBudget24").value=c?.rounds?String(c.rounds):"";
   el("task21").closest("div")!.hidden=!id;
   set("taskMsg21","");
   if(!id){set("cost21",tr("暂无可选事项","No visible task"));return}
   const ms=used?.ms??0,budget=(c?.minutes??0)*MINUTE;
   const delta=ms-budget;
   const status=!budget?tr("未设预算","No budget"):delta>0?tr("超出 ","Over ")+fmt(delta):tr("剩余 ","Left ")+fmt(-delta);
   panel("cost21",'<b>'+tr("累计 ","Total ")+fmt(ms)+' · '+(used?.rounds??0)+(c?.rounds?"/"+c.rounds:"")+tr(" 轮"," rounds")+ '</b> &nbsp; '+(budget?Math.floor(100*ms/budget)+'% · ':"")+status+(budget?bar(ms,budget):"")+(c?.rounds?bar(used?.rounds??0,c.rounds):""));
 }
 function show(){
   const d=input("day21").value;
   if(!d||!input("day21").validity.valid)return;
   const y=Number(d.slice(0,4));
   if(!data||year!==y){
     data=aggregate(records,snapshot,y);year=y;
     const days=data.yearDays;
     const lead=(new Date(midnight(days[0].day)+28800000).getUTCDay()+6)%7;
     const weeks=Math.ceil((days.length+lead)/7);
     el("heat21").style.gridTemplateColumns="repeat("+weeks+",minmax(10px,1fr))";
     const monthly=Array<number>(12).fill(0);
     panel("heat21",days.map((s,i)=>{
       monthly[Number(s.day.slice(5,7))-1]+=s.ms;
       const label=s.day+" · "+fmt(s.ms);
       const tag=s.day.endsWith("-01")?'<span style="grid-column:'+ (Math.floor((lead+i)/7)+1)+' / span 3;grid-row:1">'+s.day.slice(5,7)+'</span>':"";
       return tag+'<button title="'+label+'" aria-label="'+label+'" data-go="'+s.day+'" data-level="'+heat(s.ms)+'" style="grid-row:'+((lead+i)%7+2)+';grid-column:'+(Math.floor((lead+i)/7)+1)+'"></button>';
     }).join(""));
     const peak=Math.max(1,...monthly);
     requestAnimationFrame(()=>{
       if(!modal.open)return;
       const key=el("heat21").querySelector<HTMLElement>('[data-go="'+d+'"]');
       const viewport=el("heatScroll21");
       if(key)viewport.scrollLeft=key.offsetLeft-viewport.clientWidth/2;
     });
     panel("trend21",monthly.map((v,i)=>'<div><b>'+fmt(v)+'</b>'+bar(v,peak)+'<span>'+pad(i+1)+tr(" 月","")+'</span></div>').join(""));
     set("year21",y+tr(" 年 · 热力图与月度趋势"," · Year and monthly trend"));
   }
   const scope=d.slice(0,[10,7,4][select("range21").selectedIndex]);
   const a=rangeTotals(data,scope,folder,configs);
   extra.draw(data.yearDays,records,scope,snapshot,data.counts,a.quad,!!el("status21").textContent,data.budgetDays);
   const metric=(k:string,v:string)=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>';
   panel("metrics21",metric(scope,fmt(a.ms))+metric(tr("核定番茄","Rounds"),String(a.rounds))+metric(tr("有记录天数","Active days"),String(a.days)));
   const line=(label:string,ms:number,n:number,limit:number)=>'<div class="line21"><span>'+esc(label)+'</span><b>'+fmt(ms)+' · '+n+tr(" 轮"," rounds")+'</b>'+bar(ms,limit)+'</div>';
   const usage=projectBoard?projectFolderUsage(data.yearDays.filter(d=>d.day.startsWith(scope)),projectBoard):new Map<string,number>();
   const projectLine=(id:string,ms:number)=>'<div class="line21"><span>'+esc(id==="root"?tr("根目录（含子文件夹）","Root incl. subfolders"):projectBoard!.path(id))+'</span><b>'+fmt(ms)+'</b>'+bar(ms,a.ms)+'</div>';
   panel("projects21",[...usage].sort((a,b)=>b[1]-a[1]).map(([id,ms])=>projectLine(id,ms)).join("")||tr("暂无可归属记录","No assigned time"));
   panel("quadrants21",qNames.slice(1).map((title,i)=>metric(title,fmt(a.quad[i+1]))).join(""));
   set("other21",qNames[0]+" "+fmt(a.quad[0])+" · "+tr("重叠待核对 ","Unassigned overlap ")+fmt(a.conflict));
   const byTask=new Map(data.counts);
   for(const [id,c] of configs)if((c.minutes||c.rounds)&&titles.has(id)&&!byTask.has(id))byTask.set(id,{ms:0,rounds:0});
   const totals=[...byTask].sort((a,b)=>b[1].ms-a[1].ms);
   panel("all21",totals.map(([id,v])=>{
     const budget=(configs.get(id)?.minutes??0)*MINUTE;
     const want=configs.get(id)?.rounds;const label=name(id)+(want?tr(" · 预估 "," · Target ")+want+tr(" 轮"," rounds"):"")+(budget?tr(" · 预算 "," · budget ")+fmt(budget)+(v.ms>budget?tr(" · 超出 "," · over ")+fmt(v.ms-budget):""):"");
     return line(label,v.ms,v.rounds,budget||totals[0][1].ms);
   }).join("")||"—");
 }
 async function refresh(){
   if(saving)return;
   const request=++rev;loading=true;
   el("view21").hidden=true;set("status21",tr("正在核对历史…","Loading…"));
   const selected=select("task21").value;
   try{
     const head=await readHead();
     const [list,manual,overlay,raw,keys]=await Promise.all([checkedHistory("1900-01-01",head),readManual(),readExclusions(),nt.data(),nt.storage.keys(),readGoal()]);
     const scope=applyExclusions(list.records,overlay,head);
     const profiles=new Map<string,Config>();
     const subset=keys.filter(k=>k.startsWith(prefix));
     for(let i=0;i<subset.length;i+=12){
       if(rev!==request)return;
       await Promise.all(subset.slice(i,i+12).map(async key=>{
         const v=await nt.storage.get(key);
         if(!valid(v))throw Error("Invalid preference");
         profiles.set(key.slice(prefix.length),v);
       }));
     }
     if(rev!==request)return;
     const extension=await extra.read(keys);
     if(request!==rev)return;
     const board=new Board(raw);projectBoard=board;folderNames=focusFolderChoices(board);extra.bind(board,profiles,extension);
     const path=(id:string|null)=>board.parents(id).map(f=>f.name).join(" / ")||tr("根目录","Root");
     titles=new Map(raw.tasks.map(t=>[t.id,t.title]));
     project=new Map(raw.tasks.map(t=>[t.id,path(t.folder_id)]));
     configs=profiles;
     const inputRounds=[...scope.records,...manual.rounds,...(head?[head]:[])];
     const corrections=await readCorrections(inputRounds);
     if(request!==rev)return;
     records=projectCorrections(inputRounds,corrections);
     data=undefined;snapshot=Date.now();
     const partial=list.unavailable||scope.unavailable||corrections.partial||manual.conflicts||manual.unavailable;
     set("status21",partial?tr("部分记录未核实，仅汇总成功读取的部分。","Partial data only."):"");
     set("stamp21",tr("截至 ","As of ")+new Date(snapshot+28800000).toISOString().slice(5,16).replace("T"," "));
     const t=select("task21");
     const sorted=raw.tasks.slice().sort((a,b)=>Number(!!a.done_at)-Number(!!b.done_at)||a.title.localeCompare(b.title));
     t.innerHTML=sorted.map(x=>option(x.id,x.title+" · "+path(x.folder_id))).join("");
     const initial=preferred||selected||head?.taskId||"";
     preferred="";
     if(titles.has(initial))t.value=initial;
     pickTask=t.value;
     input("n21").value=goalOK?String(goal):"";
     set("goalMsg21",goalOK?"":tr("读取目标失败","Goal unavailable"));
     show();cost();el("view21").hidden=false;
   }catch{
     if(request===rev)set("status21",tr("无法核对数据，请刷新后再试。","Could not verify data. Refresh to retry."));
   }finally{if(request===rev)loading=false}
 }
 async function save(isGoal:boolean){
   if(saving||loading)return;
   const field=input(isGoal?"n21":"budget21");
   const n=Number(field.value),key=isGoal?goalKey:prefix+pickTask;
   const feedback=isGoal?"goalMsg21":"taskMsg21";
   const value=isGoal?n:{minutes:n,rounds:Number(input("roundBudget24").value),q:select("q21").selectedIndex};
   if(!field.validity.valid||!isGoal&&!input("roundBudget24").validity.valid||!(isGoal?validGoal(value):valid(value)&&titles.has(pickTask))){
     set(feedback,tr("请检查整数范围","Check the allowed integer range"));return;
   }
   const same=(a:unknown,b:unknown)=>a===b||(a==null&&b==null)||(valid(a)&&valid(b)&&a.q===b.q&&a.minutes===b.minutes&&(a.rounds??0)===(b.rounds??0));
   saving=true;
   const fields=modal.querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLSelectElement>("input:not(:disabled),button:not(#close21):not(:disabled),select:not(:disabled)");
   fields.forEach(f=>f.disabled=true);
   try{
     const old=await nt.storage.get(key);
     if(!same(isGoal?old??4:old,isGoal?goal:configs.get(pickTask)))throw Error("changed");
     try{await nt.storage.set(key,value)}catch{/* confirm by readback */}
     if(!same(await nt.storage.get(key),value))throw Error("unconfirmed");
     if(typeof value==="number"){readGoalRev++;goal=value;goalOK=true;showGoal()}
     else{configs.set(pickTask,value);show();cost()}
     set(feedback,tr("已保存","Saved"));
   }catch{set(feedback,tr("保存未确认或数据已变化，请刷新核对。","Unconfirmed or changed. Please refresh."))}
   finally{saving=false;fields.forEach(f=>f.disabled=false)}
 }
 select("range21").onchange=show;
 input("day21").onchange=show;
 select("task21").onchange=()=>{pickTask=select("task21").value;cost()};
 el("saveGoal21").onclick=()=>void save(true);
 el("saveTask21").onclick=()=>void save(false);
 el("close21").onclick=()=>modal.close();
 modal.onclose=()=>{rev++;loading=false};
 el("refresh21").onclick=()=>void refresh();
 el("heat21").onclick=e=>{
   const d=(e.target as HTMLElement).closest<HTMLElement>("[data-go]")?.dataset.go;
   if(d){modal.close();pick(d)}
 };
 function open(day:string,month:boolean,task:string){
   if(saving)return;
   input("day21").value=day;select("range21").selectedIndex=month?1:0;
   preferred=task==="free"?"":task;modal.showModal();el('close21').focus({preventScroll:true});modal.scrollTop=0;void refresh();
 }
 set("open21",tr("分析与预算","Insights"));
 set("goalTitle21",tr("今日目标","Today"));
 set("goalEdit21",tr("调整","Edit"));
 void readGoal();
 return {open,dailyGoal,readGoal};
}

export function countToday(rows:LedgerRound[],now:number){
 return activeSpans(rows,now,bjDay(now),1).stats[0].full;
}

