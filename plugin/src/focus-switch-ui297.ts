
import type {Start} from "./focus";
import "./journal-297.css";
type Translate=(zh:string,en:string)=>string;
export function askSwitch297(tr:Translate,from:string,targets:readonly {request:Start;label:string}[]):Promise<Start|undefined>{
  if(!targets.length||document.querySelector(".switchPrompt297[open]"))return Promise.resolve(undefined);
  const d=document.createElement("dialog");d.className="switchPrompt297";
  const h=document.createElement("h2");h.id="switchTitle297";h.textContent=tr("切换专注事项？","Switch focus task?");d.setAttribute("aria-labelledby",h.id);
  const p=document.createElement("p");p.textContent=tr("先保存「","First save tracked time for “")+from+tr("」已经计入的时间，再开下一轮。不勾选任务完成。","”, then start a new timer. No task is marked complete.");
  const label=document.createElement("label"),select=document.createElement("select");
  const intro=document.createElement("span");intro.textContent=tr("切换到","Switch to");label.append(intro,select);
  if(targets.length>1)select.append(new Option(tr("请选择另一事项","Choose a different task"),""));
  targets.forEach((t,i)=>select.append(new Option(t.label,String(i))));
  const footer=document.createElement("footer"),cancel=document.createElement("button"),ok=document.createElement("button");
  cancel.type=ok.type="button";cancel.textContent=tr("继续原轮","Keep current timer");ok.className="confirm297";ok.textContent=tr("结束并切换","Finish and switch");
  ok.disabled=!select.value;select.onchange=()=>{ok.disabled=!select.value};
  footer.append(cancel,ok);d.append(h,p,label,footer);document.body.append(d);
  const prior=document.activeElement as HTMLElement|null;
  return new Promise(resolve=>{
    let settled=false;
    const end=(next?:Start)=>{
      if(settled)return;settled=true;d.remove();if(prior?.isConnected)prior.focus({preventScroll:true});resolve(next);
    };
    cancel.onclick=()=>end();
    ok.onclick=()=>{const target=select.value&&targets[Number(select.value)];if(target)end(target.request)};
    d.oncancel=e=>{e.preventDefault();end()};d.onclose=()=>end();
    try{d.showModal();if(targets.length>1)select.focus();else cancel.focus()}catch{end()}
  });
}
