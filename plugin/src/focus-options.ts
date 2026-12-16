import {installFlow} from "./flow24";
import {FOCUS,MAX_TIMER,MINUTE,validStartLimit} from "./focus";

const settingsKey="focus:timer-settings:v1";
type Choice="25"|"50"|"custom"|"up";
type Preference={choice:Choice;minutes:number};
type Lang=(zh:string,en:string)=>string;
const DEFAULT:Preference={choice:"25",minutes:25};
function usable(value:unknown):value is Preference {
  if(!value||typeof value!=="object")return false;
  const p=value as Partial<Preference>;
  return ["25","50","custom","up"].includes(p.choice??"")&&typeof p.minutes==="number"&&
    p.minutes>=1&&validStartLimit(p.minutes*MINUTE);
}
export function installTimerOptions(container:HTMLElement,tr:Lang,onChange:()=>void){
  const type=document.createElement("label"),custom=document.createElement("label");
  const typeName=document.createElement("span"),customName=document.createElement("span"),hint=document.createElement("small");
  const choice=document.createElement("select"),minutes=document.createElement("input");
  choice.className="focusOptionChoice";minutes.className="focusOptionMinutes";
  minutes.type="number";minutes.min="1";minutes.max=String(MAX_TIMER/MINUTE);minutes.step="1";minutes.inputMode="numeric";
  const labels=new Map<Choice,[string,string]>([["25",["25 分钟","25 minutes"]],["50",["50 分钟","50 minutes"]],
    ["custom",["自定义","Custom"]],["up",["正计时","Count up"]]]);
  for(const [key] of labels){const item=document.createElement("option");item.value=key;choice.append(item)}
  const disclosure=document.createElement("details"),summary=document.createElement("summary"),body=document.createElement("div");
  disclosure.className="timerSetup25";body.className="timerSetupBody25";disclosure.append(summary,body);container.append(disclosure);
  type.append(typeName,choice);custom.append(customName,minutes);body.append(type,custom,hint);
  const presets=document.createElement("div");
  presets.className="researchPresets";
  const buttons=[7,15,25,45,60,0].map(min=>{
    const btn=document.createElement("button");btn.type="button";
    btn.onclick=()=>{
      if(choice.disabled)return;
      choice.value=min===25?"25":min===0?"up":"custom";
      if(min>0&&min!==25)minutes.value=String(min);
      changed();
    };
    presets.appendChild(btn);return {min,btn};
  });
  body.append(presets);
  minutes.value=String(DEFAULT.minutes);choice.value=DEFAULT.choice;
  let dirty=false, change=0;
  const value=()=>{
    if(choice.value==="up")return 0;
    if(choice.value==="25")return FOCUS;
    if(choice.value==="50")return 50*MINUTE;
    if(!/^\d{1,3}$/.test(minutes.value))return undefined;
    const n=Number(minutes.value)*MINUTE;
    return n!==0&&validStartLimit(n)?n:undefined;
  };
  const flow=installFlow(body,()=>{const ms=value();return ms===undefined?undefined:ms/MINUTE},n=>{
    choice.value=n===0?"up":n===25?"25":n===50?"50":"custom";minutes.value=String(n||25);changed();
  });
  function refresh(){
    flow.label();
    const v=value(),caption=v===undefined?tr("时长待填写","duration needed"):v===0?tr("正计时","count up"):v/MINUTE+tr(" 分钟"," min");
    const shown=tr("计时设置","Timer settings")+" · "+caption;
    if(summary.textContent!==shown)summary.textContent=shown;
    for(const {min,btn} of buttons){
      const label=min?min+tr(" 分"," min"):tr("正计时","Up");
      if(btn.textContent!==label)btn.textContent=label;
      btn.setAttribute("aria-pressed",String(value()===min*MINUTE));
      btn.disabled=choice.disabled;
    }
    typeName.textContent=tr("计时方式","Timer");
    customName.textContent=tr("分钟","Minutes");
    for(const opt of Array.from(choice.options)){
      const label=labels.get(opt.value as Choice);if(label)opt.textContent=tr(...label);
    }
    custom.hidden=choice.value!=="custom";
    hint.textContent=value()===undefined?tr("请输入 1–180 的整数分钟。","Enter a whole number from 1 to 180."):
      choice.value==="up"?tr("手动结束，暂停不计。","Stop manually. Pauses are excluded."):"";
    hint.hidden=!hint.textContent;
    minutes.setAttribute("aria-invalid",String(value()===undefined));
  }
  function changed(){dirty=true;change++;refresh();onChange()}
  choice.addEventListener("change",changed);minutes.addEventListener("input",changed);
  refresh();
  return {
    value,refresh,cycle:flow.cycle,
    async sync(){
      const before=change;await flow.sync();
      if(dirty)return;
      try{
        const p=await nt.storage.get(settingsKey);
        if(dirty||before!==change||!usable(p))return;
        if(choice.value===p.choice&&minutes.value===String(p.minutes))return;
        choice.value=p.choice;minutes.value=String(p.minutes);refresh();onChange();
      }catch{/* A missing preference is never a reason to block counting. */}
    },
    async commit(){
      if(!dirty)return;
      const ms=value(); if(ms===undefined)return;
      const n=change, selected=choice.value as Choice;
      // Preserve the prior custom duration while switching between presets.
      const raw=Number(minutes.value);
      const customMins=raw>=1&&validStartLimit(raw*MINUTE)?raw:DEFAULT.minutes;
      const p:Preference={choice:selected,minutes:customMins};
      try{
        // This secondary option write cannot roll back an already started timer.
        await nt.storage.set(settingsKey,p);
        if(change===n)dirty=false;
      }catch{/* Keep current options for this page rather than retrying blindly. */}
    }
  };
}
