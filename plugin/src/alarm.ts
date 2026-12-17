import {pauseMenu,reviewPopup} from "./review24";
import {restMins,canExtend,hasNext,view,readHead,type Round} from "./focus";
import {makeEndGate,liveDeadline,type EndTicket} from "./alarm-ticket";
import "./alarm.css";
import "./alarm25.css";
import "./alarm26.css";
import {adaptiveSetting} from "./focus-tools-ui29";
import {suggestBreak,effectiveMs} from "./focus-tools29";
import {natural} from "./focus-extra";

const id="inbox-focus-end";
type Tr=(cn:string,en:string)=>string;
type Command="rest"|"extend"|"nextRound"|`rest:${number}`;
type ExtraOptions={tail?:(r:Round)=>void;adaptive?:(value:boolean)=>void;laterCount?:(r:Round)=>Promise<number|undefined>;openLaterNotes?:(r:Round)=>void;folderLabel?:(r:Round)=>string};
export function alarms(tr:Tr,sound:()=>void,act:(command:Command)=>void,parent:HTMLElement,eligible:()=>boolean,continueLater?:(r:Round)=>(()=>void)|undefined,opts?:ExtraOptions){
  const tools=document.createElement("details"),summary=document.createElement("summary"),buttons=document.createElement("div");
  const line=document.createElement("small");tools.className="alarmTools25";line.className="alarmStatus";line.setAttribute("role","status");
  summary.textContent=tr("到点提醒","End alerts");tools.append(summary,line,buttons);parent.after(tools);
  const button=(name:string)=>{const b=document.createElement("button");b.type="button";b.textContent=name;return b};
  const preview=button(tr("预览应用内弹窗","Preview in-app popup"));preview.className="alarmPreview25";buttons.append(preview);
  let adaptive=false;
  const prefs=adaptiveSetting(buttons,tr,on=>{adaptive=on;opts?.adaptive?.(on)});
  const reopen=button(tr("本轮到点 · 查看","Time up · Review"));reopen.className="alarmReopen25";reopen.hidden=true;parent.after(reopen);
  const popup=document.createElement("dialog");popup.className="timeUp21 end26";
  popup.setAttribute("aria-labelledby","ring21");popup.setAttribute("aria-describedby","endFacts26");
  popup.innerHTML='<h2 id="ring21" tabindex="-1"></h2><p id="endFacts26"></p><p id="endOwner26" hidden></p><div class="actions21"><button class="endPrimary26" type="button"></button></div><details class="endMore26"><summary></summary><div class="endSecondary26"><button class="endExtend26" type="button"></button><button class="again24" type="button"></button><small id="endProgress26" hidden></small><div class="result24"></div></div></details><small id="endActionStatus26" role="status" hidden></small><button class="dismiss21" type="button"></button>';
  document.body.append(popup);
  const get=<T extends HTMLElement>(selector:string)=>popup.querySelector<T>(selector)!;
  const primary=get<HTMLButtonElement>(".endPrimary26"),extend=get<HTMLButtonElement>(".endExtend26"),again=get<HTMLButtonElement>(".again24"),close=get<HTMLButtonElement>(".dismiss21");
  const roundNotes=button("");roundNotes.className="endNotes295";roundNotes.hidden=true;
  roundNotes.setAttribute("aria-haspopup","dialog");get(".actions21").after(roundNotes);
  let noteProbe=0;
  const extra=button(tr("补记到点后的专注","Confirm extra focus"));extra.className="extraAction29";extra.hidden=true;get(".endSecondary26").insertBefore(extra,get(".result24"));
  const smart=button("");smart.className="adaptiveAction29";smart.hidden=true;get(".endSecondary26").insertBefore(smart,get(".result24"));
  const later=button(tr("为同一事项续排","Schedule another block"));later.className="endLater28";later.hidden=true;get(".endSecondary26").insertBefore(later,get(".result24"));
  const title=get<HTMLElement>("h2"),detail=get<HTMLElement>("#endFacts26"),owner=get<HTMLElement>("#endOwner26"),more=get<HTMLDetailsElement>(".endMore26"),actions=get<HTMLElement>(".actions21"),status=get<HTMLElement>("#endActionStatus26");
  get<HTMLElement>(".endMore26>summary").textContent=tr("其他操作","More actions");
  const review=reviewPopup(get(".result24"),get("#endProgress26")),pause=pauseMenu(parent),gate=makeEndGate();
  let reviewStarted=false,primaryAction:Command|undefined;
  let showing:Round|undefined,deferred:Round|undefined,activeProbe=false,seq=0,queue=Promise.resolve();
  let previewing=false,composing=false,previousFocus:HTMLElement|null=null,resolving=false;
  const normal=()=>nt.context.can?.notify?tr("应用内弹窗与系统横幅是两件事。系统横幅由 NextTodo 和系统设置决定。","The in-app popup and OS banner are separate. System settings control banners."):tr("网页可预览和显示应用内弹窗，不能发系统横幅。","The web app shows in-app popups only.");
  line.textContent=normal();
  const interactive=()=>eligible()&&!document.hidden&&document.hasFocus();
  const editFocused=()=>{
    const el=document.activeElement;
    return composing||el instanceof HTMLElement&&!!el.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])");
  };
  close.onclick=()=>popup.close();
  popup.addEventListener("close",()=>{
    if(previewing)previewing=false;
    showing=undefined;++noteProbe;roundNotes.hidden=true;roundNotes.onclick=null;
    reviewStarted=false;void review(undefined);
    if(previousFocus?.isConnected&&previousFocus.getClientRects().length)previousFocus.focus({preventScroll:true});
    previousFocus=null;
  });
  window.addEventListener("blur",()=>gate.discard());
  document.addEventListener("visibilitychange",()=>{if(document.hidden)gate.discard()});
  document.addEventListener("compositionstart",()=>{composing=true});
  document.addEventListener("compositionend",()=>{composing=false});
  function show(r:Round|undefined,kind:"focus"|"break"|"preview",now:number){
    if(popup.open)return false;
    previewing=kind==="preview";showing=kind==="preview"?undefined:r;
    const v=r?view(r,now):undefined,c=r?.cycle;
    const elapsed=Math.floor((v?.elapsed??0)/1000),mins=Math.floor(elapsed/60),secs=elapsed%60;
    title.textContent=kind==="preview"?tr("应用内弹窗预览","In-app popup preview"):
      kind==="break"?tr("休息结束","Break over"):tr("这一轮专注结束了","Focus complete");
    detail.textContent=kind==="preview"?tr("仅预览，不改变计时，也不发系统通知。","Preview only. No timer changes or system notification."):
      kind==="break"?tr("准备好再开始下一轮。","Start another round when ready."):
        tr("已记录 "+(mins?mins+" 分钟":"")+(secs?(mins?" ":"")+secs+" 秒":"")+(mins||secs?"":"不足 1 秒"),"Recorded "+(mins?mins+" min":"")+(secs?(mins?" ":"")+secs+" sec":"")+(mins||secs?"":"under 1 sec"));
    owner.hidden=kind!=="focus";owner.textContent=r?.folderId?opts?.folderLabel?.(r)??tr("文件夹专注","Folder focus"):r?.taskId==="free"?tr("自由专注","Free focus"):"";
    if(!owner.textContent)owner.hidden=true;
    status.hidden=true;status.textContent="";
    primaryAction=kind==="focus"&&r&&r.restUntil===undefined?"rest":kind==="break"&&hasNext(r,now)?"nextRound":undefined;
    actions.hidden=!primaryAction;
    if(primaryAction==="rest")primary.textContent=tr("休息 "+restMins(r)+" 分钟","Take a "+restMins(r)+" min break");
    if(primaryAction==="nextRound")primary.textContent=tr("开始下一轮","Start next round");
    extend.textContent=tr("延长本轮 5 分钟","Extend this round by 5 min");
    extend.hidden=kind!=="focus"||!r||!v||!canExtend(r,v);
    again.textContent=tr("另起下一轮","Start a new round")+(c?" · "+(c.step+1)+" / "+c.rounds:"");
    again.hidden=kind!=="focus"||!hasNext(r,now);
    const action=kind==="focus"&&r?continueLater?.(r):undefined;
    later.hidden=!action;
    later.onclick=action?()=>{popup.close();action()}:null;
    extra.hidden=kind!=="focus"||!r||!natural(r)||!opts?.tail;
    extra.onclick=r&&opts?.tail?()=>{popup.close();opts.tail?.(r)}:null;
    const suggestion=kind==="focus"&&adaptive&&r?suggestBreak(effectiveMs(r)):undefined;
    smart.hidden=suggestion===undefined||r?.restUntil!==undefined||suggestion===restMins(r);
    smart.textContent=suggestion===undefined?"":tr("按实计休息 "+suggestion+" 分钟","Suggested break: "+suggestion+" min");
    smart.onclick=suggestion===undefined?null:()=>void verifyAction(`rest:${suggestion}`);
    more.open=false;more.hidden=kind!=="focus"||!r;
    reviewStarted=false;void review(undefined);
    close.textContent=tr("知道了","Dismiss");
    previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    try{popup.showModal()}catch{showing=undefined;previewing=false;previousFocus=null;return false}
    title.focus({preventScroll:true});
    const n=++noteProbe;roundNotes.hidden=true;roundNotes.onclick=null;
    if(kind==="focus"&&r?.closed&&opts?.laterCount&&opts.openLaterNotes){
      const item=r;
      void opts.laterCount(item).then(count=>{
        if(n!==noteProbe||!popup.open||showing!==item||!count)return;
        roundNotes.textContent=tr("本轮晚点处理 · ","For later this round · ")+count;
        roundNotes.hidden=false;
        roundNotes.onclick=()=>{
          if(!popup.open||showing!==item||n!==noteProbe)return;
          popup.close();opts.openLaterNotes?.(item);
        };
      }).catch(()=>{});
    }
    if(kind==="focus"&&r?.taskId&&r.taskId!=="free"){
      const item=r;
      void nt.data().then(data=>{
        if(!popup.open||showing!==item)return;
        owner.textContent=data.tasks.find(t=>t.id===item.taskId)?.title??tr("原事项不可见","Original task unavailable");
        owner.hidden=false;
      }).catch(()=>{
        if(!popup.open||showing!==item)return;
        owner.textContent=tr("未核对到原事项","Original task unconfirmed");owner.hidden=false;
      });
    }
    return true;
  }
  function offer(r:Round,kind:"focus"|"break",now:number){
    const blocking=Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).some(d=>d!==parent.closest("dialog"));
    if(!blocking&&!editFocused()&&show(r,kind,now)){sound();return}
    if(kind==="focus"){deferred=r;reopen.hidden=false}
  }
  more.addEventListener("toggle",()=>{
    if(!more.open||!showing||reviewStarted||!popup.open)return;
    reviewStarted=true;void review(showing).catch(()=>{});
  });
  preview.onclick=()=>{show(undefined,"preview",Date.now())};
  reopen.onclick=()=>{if(deferred&&show(deferred,"focus",Date.now())){deferred=undefined;reopen.hidden=true}};
  const verifyAction=async(command:Command)=>{
    if(!showing||resolving)return;
    const snap=showing;resolving=true;
    try{
      const live=await readHead();
      if(!popup.open||showing!==snap)return;
      if(!live||live.id!==snap.id||live.rev!==snap.rev){
        popup.close();line.textContent=tr("计时状态已经变化，未执行。","Timer changed; nothing done.");return;
      }
      popup.close();act(command);
    }catch{
      status.hidden=false;status.textContent=tr("未核对到本轮，先返回计时器。","Round unavailable; check the timer.");
    }
    finally{resolving=false}
  };
  primary.onclick=()=>{if(primaryAction)void verifyAction(primaryAction)};
  extend.onclick=()=>void verifyAction("extend");again.onclick=()=>void verifyAction("nextRound");
  if(nt.context.can?.notify){
    const probe=button(tr("发送系统测试通知","Send OS test notification"));probe.className="alertProbe21";buttons.append(probe);
    probe.onclick=async()=>{
      if(activeProbe)return;activeProbe=true;probe.disabled=true;
      try{
        await nt.notify.schedule({id:"focus-check",at:Date.now()+5500,title:tr("专注提醒测试","Focus alert test"),body:tr("这是一条系统测试；没有改变计时。","OS test only; timer unchanged.")});
        line.textContent=tr("已交给本机安排，约 5 秒。请看系统通知中心；不会弹应用内框。","Submitted for about 5 seconds. Check system notifications; no in-app dialog.");
      }catch{line.textContent=tr("系统测试未确认，请核对系统通知。","OS test unconfirmed. Check system notifications.")}
      finally{setTimeout(()=>{activeProbe=false;probe.disabled=false},5600)}
    };
  }
  function schedule(r:Round){
    const n=++seq;
    queue=queue.then(async()=>{
      if(n!==seq)return;
      if(!nt.context.can?.notify){line.textContent=normal();return}
      const end=liveDeadline(r,Date.now());
      try{
        if(end&&end.at>Date.now()+1000)await nt.notify.schedule({id,at:end.at,
          title:end.kind==="break"?tr("休息结束","Break over"):tr("本轮专注结束","Focus complete")});
        else await nt.notify.cancel(id);
        if(n===seq)line.textContent=end&&end.at>Date.now()?tr("已交本机安排；不表示系统横幅已经出现。","Submitted to this device; not proof of delivery."):normal();
      }catch{if(n===seq)line.textContent=tr("系统通知状态未确认，请到系统通知中心核对。","System notification status unconfirmed.")}
    });
    return queue;
  }
  // Late finish: no delayed modal or sound. Reuse the authenticated review action.
  let seenLate="";
  const late=document.createElement("button");
  late.hidden=true;late.type="button";late.className="late2";document.body.append(late);
  function notice(r:Round,now:number){
    if(!r.natural||r.restUntil||r.rev===seenLate||now-r.runs.at(-1)!>12*3600000)return;
    seenLate=r.rev;
    late.textContent=tr("专注已结束 · 查看本轮","Time up · Review");
    late.onclick=async()=>{
      late.hidden=true;
      const current=await readHead().catch(()=>undefined);
      if(current?.rev!==r.rev){seenLate="";return}
      offer(r,"focus",Date.now());
      void nt.storage.set("lastSeen2",r.rev).catch(()=>{});
    };
    void nt.storage.get("lastSeen2").then(value=>{
      if(currentRev===r.rev&&value!==r.rev&&!popup.open)late.hidden=false;
    }).catch(()=>{});
  }
  let currentRev="",dismissed="",observed:Round|undefined,previousId="";
  const flag=document.createElement("button");
  flag.className="late2";flag.hidden=true;flag.type="button";document.body.append(flag);
  flag.onclick=()=>{dismissed=currentRev;flag.hidden=true};
  function checkChange(r:Round|undefined,now:number){
    if(!r||r.rev!==previousId)flag.hidden=true;
    const old=observed;observed=r;previousId=r?.rev??"";
    if(!r||r.rev===dismissed)return;
    if(old&&old.id!==r.id&&!old.closed&&!view(old,now).done){
      flag.textContent="当前轮次已切换，请核对其他设备 · 知道了";flag.hidden=false;
    }
    const state=view(r,now);
    if(state.stopwatch&&state.mode==="running"&&state.elapsed>=120*60000){
      flag.textContent="正计时已超过 2 小时，请核对是否忘停 · 知道了";flag.hidden=false;
    }
  }
  function watch(r:Round|undefined,now:number){
    currentRev=r?.rev??"";checkChange(r,now);
    if(currentRev!==seenLate)late.hidden=true;
    if(r?.natural&&r.closed&&!popup.open&&now-r.runs.at(-1)!>4000)notice(r,now);
    pause(r);
    if(showing&&popup.open&&(showing.id!==r?.id||showing.rev!==r.rev))popup.close();
    if(deferred&&deferred.id!==r?.id){deferred=undefined;reopen.hidden=true}
    const happened=gate.watch(r,now,interactive());
    if(happened&&r)offer(r,"break",now);
  }
  return {watch,schedule,settings:prefs.load,
    beforeSeal:(old:Round|undefined,now:number)=>gate.beforeSeal(old,now,interactive()),
    sealed:(t:EndTicket|undefined,r:Round,now:number)=>{currentRev=r.rev;
      if(gate.verified(t,r,now,interactive())){seenLate=r.rev;void nt.storage.set("lastSeen2",r.rev).catch(()=>{});offer(r,"focus",now)}
      else notice(r,now)}
  };
}