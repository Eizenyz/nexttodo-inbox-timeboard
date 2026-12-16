import {readRoundOutcomes,saveRoundOutcome} from "./focus-outcomes";
import type {Round} from "./focus";

type Tr=(zh:string,en:string)=>string;
type Read=()=>{round?:Round;ready:boolean;visible:boolean};
export function installRoundResult(root:HTMLElement,tr:Tr,read:Read,saved:()=>void){
  const box=document.createElement("details"),heading=document.createElement("summary"),row=document.createElement("div"),
    input=document.createElement("input"),button=document.createElement("button"),lead=document.createElement("p"),status=document.createElement("p");
  root.classList.add("researchNotes","roundResultEditor");root.replaceChildren(box);
  input.type="text";input.autocomplete="off";input.maxLength=240;input.enterKeyHint="done";button.type="button";
  row.className="researchRow";lead.className="researchHint";status.className="researchStatus";status.setAttribute("role","status");
  row.append(input,button);box.append(heading,lead,row,status);
  let key="",revision:string|undefined,seq=0,loaded=false,dirty=false,pending=false,unknown=false,composing=false,lastIme=-Infinity;
  const say=(s:string)=>{status.textContent=s;status.hidden=!s};
  const text=(e:HTMLElement,s:string)=>{if(e.textContent!==s)e.textContent=s};
  const controls=()=>{input.readOnly=pending||!loaded||unknown;button.disabled=pending||!loaded&&!unknown;
    text(button,unknown?tr("核对","Check"):tr("保存","Save"))};
  async function lookup(r:Round){
    const n=++seq;
    try{
      const found=await readRoundOutcomes([r]);
      if(n!==seq)return;
      const row=found.rows.get(r.id);
      if(dirty&&!unknown&&revision!==row?.tip){loaded=false;say(tr("另一处已改结果。关掉计时器再打开核对。","The result changed elsewhere. Reopen the timer to check."));controls();return}
      const changed=revision!==row?.tip;
      revision=row?.tip;loaded=!found.unavailable;
      if(unknown&&!found.unavailable){
        const verified=(row?.text??"")===input.value.trim();
        unknown=false;dirty=!verified;
        if(verified){input.value=row?.text??"";say(tr("已核对结果，未重复写入。","Result verified without a repeat write."))}
        else if(changed){loaded=false;say(tr("存档另有变化，草稿已保留。请先核对，不会覆盖。","The saved result changed. Draft retained; check before replacing."))}
        else say(tr("未查到新结果，草稿仍在。不会自动重试。","No new result found. Your draft was kept; no automatic retry."));
      }else if(!dirty&&!unknown)input.value=row?.text??"";
      if(found.unavailable)say(tr("结果暂不能核对，不会覆盖。","The result could not be verified. Nothing overwritten."));
      text(heading,row?.text?tr("本轮研究结果 · 已记录","Round result · recorded"):tr("本轮研究结果（可选）","Round result (optional)"));
    }catch{if(n===seq){loaded=false;say(tr("结果暂时读不到。","Result unavailable."))}}
    if(n===seq)controls();
  }
  function paint(){
    const {round,ready,visible}=read();
    const show=ready&&visible&&!!round?.closed;
    root.hidden=!show;
    const id=show?round!.id:"";
    if(key!==id){
      key=id;seq++;box.open=false;input.value="";dirty=loaded=unknown=false;revision=undefined;say("");controls();
      if(show)void lookup(round!);
    }
    if(show){
      if(!loaded&&!box.open)text(heading,tr("本轮研究结果（可选）","Round result (optional)"));
      text(lead,tr("记这轮实际得到了什么，和「下次从哪继续」分开。","Log what this round produced, separately from the next-time hint."));
      input.placeholder=tr("例如：验证了引理 2.3 的边界项","e.g. Verified Lemma 2.3's boundary term");
      input.setAttribute("aria-label",tr("本轮研究结果","Round research result"));
    }
  }
  async function commit(){
    const {round,ready,visible}=read();
    if(!round?.closed||!ready||!visible||key!==round.id||pending)return;
    if(unknown){void lookup(round);return}
    if(!loaded)return;
    pending=true;controls();say("");
    try{
      const x=await saveRoundOutcome(round,input.value,revision);
      if(key!==round.id)return;
      if(x.kind==="saved"){dirty=false;say(tr("已保存本轮结果。","Round result saved."));void lookup(round);saved()}
      else if(x.kind==="unconfirmed"){unknown=true;say(tr("尚未确认，请核对。不会自动重试。","Unconfirmed. Check before trying again."))}
      else if(x.kind==="stale"){loaded=false;say(tr("结果已有变动，没有覆盖。","Result changed. Nothing overwritten."))}
      else say(tr("当前结果不能保存，请核对轮次与文字。","Could not save the result. Check the round and text."));
    }finally{pending=false;controls()}
  }
  input.oninput=()=>{dirty=true};
  input.addEventListener("compositionstart",()=>{composing=true});
  input.addEventListener("compositionend",()=>{composing=false;lastIme=performance.now()});
  input.onkeydown=e=>{if(e.key==="Enter"&&!composing&&!e.isComposing&&e.keyCode!==229&&performance.now()-lastIme>125){e.preventDefault();e.stopPropagation();void commit()}};
  button.onclick=()=>void commit();
  box.ontoggle=()=>{const x=read();if(box.open&&x.round&&key===x.round.id)void lookup(x.round)};
  return {paint,refresh:()=>{const x=read();if(!pending&&x.round&&key===x.round.id)void lookup(x.round)}};
}