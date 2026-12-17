import {readComparisonPlans} from "./plans";
import {Board,plus,today,minutes,time,esc,type Item} from "./data";
import {work,workKey,validWork,occupied,capacity,freeTimes,type Busy,type Work} from "./calendar-gaps2911";
import {type Slot,validPlan,slotOf,sameTime} from "./meta";
import {currentEntries} from "./plans";
import {getResume} from "./focus-notes";
import {readMilestones} from "./focus-tools29";
import {readTaskMaterial} from "./focus-material";
import "./week2.css";
type Actions={schedule:(t:Item)=>void;jump:(day:string)=>void;begin:(id:string,limit:number)=>void;save:(item:Item,block:Busy,oldDay:string,slot:Slot)=>Promise<void>;scope:(b:Board,t:Item)=>boolean};
const dayAt=(s:string,n:number)=>plus(s,n);
export function weekView(date:()=>string,actions:Actions){
 const dlg=document.createElement("dialog");dlg.id="week2";document.body.append(dlg);
 dlg.innerHTML=`<header><strong>排程与接续</strong><button id="three2">三日</button><button id="seven2">周</button><button id="recent2">继续研究</button><button id="what2">现在做什么</button><button id="exit2" aria-label="关闭">×</button></header>
 <details><summary>可用时间与缓冲</summary><p>每行一个时段，按时间排序。缓冲只用于推荐和可用时间核算。</p><textarea id="hours2" rows="3" aria-label="可工作时间"></textarea>
 <label>缓冲分钟 <input id="buffer2" type="number" min="0" max="120"></label><button id="prefs2">保存设置</button></details>
 <p id="state2" role="status"></p><section id="days2"><div class="bar2"><button id="prev2">‹</button><button id="now2">今天</button><button id="next2">›</button><span id="period2"></span></div><p>全部项目 · 点击日期进入日程。拖到另一列改日，或点时间块编辑起止时间。红色表示冲突或超量。</p><div id="multi2"></div></section>
 <section id="action2" hidden><div class="bar2"><label>有空 <select id="len2">${[7,15,25,30,45,60,90].map(n=>'<option value="'+n+'" '+(n===45?'selected':'')+'>'+n+' 分钟</option>').join("")}</select></label>
 <select id="energy2" aria-label="状态"><option>正常</option><option>精力充沛</option><option>有点累</option><option>先做 7 分钟</option></select></div>
 <div id="advice2"></div><div id="picks2"></div></section>
 <section id="edit2" hidden><b id="editName2"></b><div class="bar2"><input type="date" id="date2" aria-label="日期"><input type="time" id="from2" aria-label="开始"><input type="time" id="to2" aria-label="结束"><button id="apply2">确认改期</button><button id="back2">返回</button></div><p id="explain2"></p></section>`;
 const get=(id:string)=>dlg.querySelector<HTMLElement>("#"+id)!;
 const value=(id:string)=>get(id) as HTMLInputElement;
 let start="",width=3,revision=0,drag:{row:Busy;d:string}|undefined,pref:Work|undefined;
 function msg(t:string){get("state2").textContent=t}
 function panel(id:string){for(const k of ["days2","action2","edit2"])get(k).hidden=k!==id}
 function edit(b:Board,row:Busy,d:string,dest=d){
   const task=b.tasks.get(row.id);if(!task||!actions.scope(b,task)||row.key.startsWith("night:")||b.reason(task)){
     msg("此项在其他范围、只读或跨午夜，请在原事项中核对。");return
   }
   panel("edit2");msg("");get("editName2").textContent=task.title;
   value("date2").value=dest;value("from2").value=time(row.a);value("to2").value=row.b===1440?"00:00":time(row.b);
   const native=row.key.startsWith("native:");
   get("explain2").textContent=native?"这是原生日程。调整会更改原事项开始时间与真实截止时间。":"只调整此插件时段，不更改原事项日期。结束选 00:00 表示当天末尾。";
   get("apply2").onclick=async()=>{
     const slot={day:value("date2").value,from:value("from2").value,to:value("to2").value};
     if(!native&&slot.to==="00:00")slot.to="24:00";
     if(!slot.from||!value("to2").value||!validPlan(slot)){msg("请选同一天的有效起止时间。");return}
     if(native&&!await nt.ui.confirm("确认修改原事项的开始和截止时间？"))return;
     if(!native){
       const now=slotOf((await currentEntries(row.id)).find(e=>e.key===row.key)?.value);
       if(!now||!sameTime(now,{day:d,from:time(row.a),to:time(row.b)})){msg("原计划已变化，请返回重选。");return}
     }
     dlg.close();await actions.save(task,row,d,slot);
   };
 }
 async function draw(){
   const n=++revision;panel("days2");msg("核对中…");get("multi2").replaceChildren();
   try{
     const board=new Board(await nt.data()),w=await work();
     const dates=Array.from({length:width},(_,i)=>dayAt(start,i));
     const shared=await readComparisonPlans(board);
     const rows=await Promise.all(dates.map(d=>occupied(board,d,shared)));
     if(n!==revision)return;
     msg("");const root=get("multi2");
     get("period2").textContent=dates[0]+" 至 "+dates.at(-1);
     root.style.setProperty("--days",String(width));
     dates.forEach((d,i)=>{
       const col=document.createElement("article"),blocks=rows[i],cap=capacity(blocks,w);
       col.dataset.date=d;
       col.innerHTML='<button class="d2">'+d.slice(5)+' 周'+"日一二三四五六"[new Date(d+"T12:00:00").getDay()]+'</button><small>计划 '+cap.load+' / '+cap.budget+' 分</small><small>可用 '+cap.free+' 分</small><strong>'+ (cap.overlap?"重叠 "+cap.overlap+" 分 ":"")+(cap.load>cap.budget?"超量 "+(cap.load-cap.budget)+" 分":"")+'</strong><small>'+(cap.outside?"窗口外 "+cap.outside+" 分":"")+'</small><div class="ribbon2">'+blocks.map(x=>'<i style="left:'+x.a/14.4+'%;width:'+(x.b-x.a)/14.4+'%"></i>').join("")+'</div>';
       col.querySelector("button")!.onclick=()=>{dlg.close();actions.jump(d)};
       col.ondragover=e=>{if(drag)e.preventDefault()};
       col.ondrop=e=>{e.preventDefault();if(drag)edit(board,drag.row,drag.d,d);drag=undefined};
       for(const x of blocks){
         const btn=document.createElement("button");btn.className="block2";
         btn.innerHTML='<b>'+time(x.a)+'–'+time(x.b)+'</b>'+esc(x.title);
         btn.draggable=true;btn.ondragstart=e=>{drag={row:x,d};e.dataTransfer?.setData("text/plain","block")};
         btn.ondragend=()=>drag=undefined;btn.onclick=()=>edit(board,x,d);col.append(btn);
       }
       root.append(col);
     })
   }catch{msg("日程读取失败，不能判断剩余时间。")}
 }
 async function suggest(recent=false){
   panel("action2");get("action2").dataset.recent=String(recent);const n=++revision;msg("");const root=get("picks2");root.replaceChildren();
   try{
    const b=new Board(await nt.data()),energy=(get("energy2") as HTMLSelectElement).selectedIndex;
    const len=Math.min(+value("len2").value,[180,180,15,7][energy]);
    const usable=(b:Board,t:Item)=>actions.scope(b,t)&&t.status==="ready"&&!b.pending(t.id)&&!t.paused;
    const a=[...b.tasks.values()].filter(t=>usable(b,t)).sort((x,y)=>(x.due?.date??"z").localeCompare(y.due?.date??"z"));
    const slots=await freeTimes(b,today(),len);
    const prefs=new Map<string,number>(),lengths=new Map<string,number>();
    for(let i=0;i<a.length;i+=12){
      if(n!==revision)return;
      await Promise.all(a.slice(i,i+12).map(async t=>{
       const v=await nt.storage.get("studio:task:v1:"+t.id) as {q:number;minutes:number}|undefined;
       if(v?.minutes)lengths.set(t.id,v.minutes);
       prefs.set(t.id,[1,4,3,2,0][v?.q??0]??1)
      }))
    }
    const recentTime=new Map<string,number>();
    if(recent){
      const keys=(await nt.storage.keys()).filter(k=>/^focus:\d{4}-\d{2}-\d{2}:s-/.test(k)).sort().reverse().slice(0,120);
      keys.unshift("focus:active:v1");
      for(let i=0;i<keys.length;i+=12){
        if(n!==revision)return;
        await Promise.all(keys.slice(i,i+12).map(async k=>{
          const h=await nt.storage.get(k) as {taskId:string;runs:number[]}|undefined;
          if(h?.taskId&&Array.isArray(h.runs)&&Number.isFinite(h.runs.at(-1)))recentTime.set(h.taskId,Math.max(recentTime.get(h.taskId)??0,h.runs.at(-1)!))
        }))
      }
    }
    const ranked=a.sort((x,y)=>{
      const score=(t:Item)=>Number(!!t.due&&t.due.date<=today())*10+(prefs.get(t.id)??0)+(energy===1&&prefs.get(t.id)===3?2:0)+Number((lengths.get(t.id)??Infinity)<=len)*2;
      return (recent?(recentTime.get(y.id)??0)-(recentTime.get(x.id)??0):0)||score(y)-score(x)
    }).slice(0,4);
    if(n!==revision)return;
    get("advice2").textContent=!a.length?"当前范围内暂无已解锁事项。":"本轮 "+len+" 分钟 · 按近期截止和象限推荐，不代表整项能在本轮完成。"+(slots.length?" 可排 "+slots.map(s=>s.from+"–"+s.to).join(" / "):" 今天未找到完整空档。");
    if(recent&&a.length)get("advice2").textContent="优先展示最近计时过的可做事项；其余按截止与象限补足。";
    for(const t of ranked){
      const [hint,marks,material]=await Promise.all([getResume(t.id).catch(()=>undefined),readMilestones(t.id).catch(()=>[]),readTaskMaterial(t.id,{storage:nt.storage,id:()=>nt.id(),canAccessTask:async id=>(await nt.data()).tasks.some(x=>x.id===id)}).catch(()=>undefined)]);
      if(n!==revision)return;
      if(!(await nt.data()).tasks.some(x=>x.id===t.id)||n!==revision)continue;
      const card=document.createElement("section");
      card.innerHTML='<b>'+esc(t.title)+'</b><p>'+esc(b.path(t.folder_id)+(lengths.has(t.id)?" · 总预算 "+lengths.get(t.id)+" 分钟":"")+(t.due?" · "+t.due.date:""))+'</p>';
      for(const [k,s] of [["上次里程碑",marks.at(-1)?.text],["接着做",hint?.row?.text],["资料",material?.status==="ready"?material.row?.text:undefined]]){
        if(s){const row=document.createElement("p");row.textContent=k+" · "+s;card.append(row)}
      }
      for(const limit of new Set([7,len])){
       const btn=document.createElement("button");btn.textContent="▶ "+limit+" 分钟";
       btn.onclick=async()=>{const live=new Board(await nt.data()),next=live.tasks.get(t.id);
         if(!next||!usable(live,next)){msg("任务已变化，请重新选择。");return}
         dlg.close();actions.begin(t.id,limit)
       };card.append(btn)
      }
      const schedule=document.createElement("button");schedule.textContent="安排下一段";schedule.onclick=async()=>{
        const fresh=new Board(await nt.data()),target=fresh.tasks.get(t.id);
        if(!target||!usable(fresh,target)){msg("状态已变化，请重新选择。");return}
        dlg.close();actions.schedule(target);
      };card.append(schedule);root.append(card)
    }
   }catch{msg("暂时无法核对任务和空档。")}
 }
 get("three2").onclick=()=>{width=3;start=date();void draw()};
 get("seven2").onclick=()=>{width=7;start=dayAt(date(),-((new Date(date()+"T12:00:00").getDay()+6)%7));void draw()};
 get("what2").onclick=()=>void suggest();
 get("recent2").onclick=()=>void suggest(true);
 get("prev2").onclick=()=>{start=dayAt(start,-width);void draw()};
 get("next2").onclick=()=>{start=dayAt(start,width);void draw()};
 get("now2").onclick=()=>{start=width===7?dayAt(today(),-((new Date(today()+"T12:00:00").getDay()+6)%7)):today();void draw()};
 get("back2").onclick=()=>void draw();
 get("len2").onchange=get("energy2").onchange=()=>void suggest(get("action2").dataset.recent==="true");
 get("exit2").onclick=()=>dlg.close();dlg.onclose=()=>{revision++};
 get("prefs2").onclick=async()=>{
   const hours=value("hours2").value.trim().split(/\n/).map(s=>{
     const [a,b]=s.trim().split(/\s*[-–]\s*/);
     if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(a)||!/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(b))return {a:-1,b:0};
     return {a:minutes(a),b:minutes(b)};
   });
   const w={hours,buffer:Number(value("buffer2").value)};
   if(!validWork(w)){msg("请用 09:00-12:00 格式，每行一段，最多六段，不能交叠。");return}
   try{
    const equal=(x:Work,y:Work)=>!!x&&x.buffer===y.buffer&&x.hours.length===y.hours.length&&x.hours.every((s,i)=>s.a===y.hours[i].a&&s.b===y.hours[i].b);
    if(!pref||!equal(await work(),pref))throw Error();
    await nt.storage.set(workKey,w);if(!equal(await work(),w))throw Error();
    pref=w;await draw();msg("可用时间已保存");
   }catch{msg("设置可能已改变，请重新打开核对。")}
 };
 return async()=>{
   dlg.showModal();width=matchMedia("(max-width:760px)").matches?3:7;
   start=date();if(width===7)start=dayAt(start,-((new Date(start+"T12:00:00").getDay()+6)%7));
   try{pref=await work();value("hours2").value=pref.hours.map(s=>time(s.a)+"-"+time(s.b)).join("\n");value("buffer2").value=String(pref.buffer);await draw()}catch{msg("未能加载设置")}
 }
}

