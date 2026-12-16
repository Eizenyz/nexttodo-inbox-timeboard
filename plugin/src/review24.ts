import {getResume,setResume} from "./focus-notes";
import {readRoundOutcomes,saveRoundOutcome} from "./focus-outcomes";
import {checkedHistory,readHead,bjDay,type Round} from "./focus";
import {applyExclusions,readExclusions} from "./focus-exclusion";
import {readCorrections,projectCorrections} from "./focus-correction";
import {activeSpans} from "./ledger";
import {tr} from "./data";

export const reasons=["未标注","临时事务","消息","被打扰","查资料","思路卡住","休息","切换任务","其他"];
export async function verifiedSet(key:string,value:number|string|number[][]){
 try{await nt.storage.set(key,value)}catch{}
 if(JSON.stringify(await nt.storage.get(key))!==JSON.stringify(value))throw Error("Save unconfirmed");
}
export function pauseMenu(parent:HTMLElement){
 const box=document.createElement("label");
 box.className="cause24";box.hidden=true;parent.after(box);
 box.innerHTML=tr("暂停原因（可选）","Pause reason")+' <select>'+reasons.map((name,i)=>'<option value="'+i+'">'+(nt.context.language==="en"?["Other","Errand","Message","Interrupted","Research","Stuck","Break","Switch","Other"][i]:name)+'</option>').join("")+'</select><small role="status"></small>';
 const select=box.querySelector("select")!,msg=box.querySelector("small")!;
 let key="";
 select.onchange=async()=>{
   const k=key;if(!k)return;
   select.disabled=true;
   try{await verifiedSet(k,+select.value);if(key===k)msg.textContent=tr("已保存","Saved")}
   catch{if(key===k)msg.textContent=tr("保存未确认","Unconfirmed")}
   finally{select.disabled=false}
 };
 return (r?:Round)=>{
   const k=r&&!r.closed&&r.runs.length%2===0?"flow24:pause:"+r.id+":"+r.runs.length:"";
   if(k===key)return;
   key=k;box.hidden=!k;msg.textContent="";select.value="0";
   if(k)void nt.storage.get(k).then(v=>{if(k===key&&typeof v==="number"&&select.value==="0")select.value=String(v)}).catch(()=>{});
 };
}
export function reviewPopup(body:HTMLElement,goal:HTMLElement){
 let generation=0;
 return async(r?:Round)=>{
   const generationHere=++generation;
   body.replaceChildren();goal.hidden=true;goal.textContent="";
   if(!r)return;
   const c=r.cycle;
   const current=c&&c.rounds>1?tr("本组第 ","Round ")+c.step+" / "+c.rounds:"";
   goal.textContent=current;goal.hidden=!current;
   const scoreKey="flow24:score:"+r.id;
   const now=Date.now(),day=bjDay(now);
   try{
     const [history,ex,goalCount]=await Promise.all([checkedHistory(day,r),readExclusions(),nt.storage.get("studio:goal:v1")]);
     if(generationHere!==generation)return;
     const arr=applyExclusions(history.records,ex,r);
     if(!history.unavailable&&!arr.unavailable){
       const input=[...arr.records,r], corrections=await readCorrections(input);
       if(!corrections.partial){
         const n=activeSpans(projectCorrections(input,corrections),now,day,1).stats[0].full;
         goal.textContent=[current,tr("今日目标 ","Today ")+n+" / "+(typeof goalCount==="number"?goalCount:4)].filter(Boolean).join(" · ");
         goal.hidden=false;
       }
     }
   }catch{}
   if(generationHere!==generation||!r.closed)return;
   const data=await nt.data().catch(()=>undefined);
   if(generationHere!==generation)return;
   const linked=data?.tasks.some(t=>t.id===r.taskId);
   const details=document.createElement("details");
   details.innerHTML='<summary>'+tr("记成果、下一步或评分（可选）","Result & rating")+'</summary><input maxlength="160" placeholder="'+tr("本轮成果","Outcome")+'"><input maxlength="240" placeholder="'+tr("下次从哪里继续","Next step")+'"><select aria-label="专注质量"><option value="0">'+tr("不评分","No rating")+'</option>'+[1,2,3,4,5].map(v=>'<option value="'+v+'">'+"★".repeat(v)+'</option>').join("")+'</select><button type="button">'+tr("保存","Save")+'</button><small role="status"></small>';
   const [out,hint]=details.querySelectorAll("input"),score=details.querySelector("select")!,save=details.querySelector("button")!,message=details.querySelector("small")!;
   out.hidden=hint.hidden=!linked;
   const [result,resume,stars]=await Promise.all([readRoundOutcomes([r]),getResume(r.taskId),nt.storage.get(scoreKey)]);
   if(generationHere!==generation)return;
   const prior=result.rows.get(r.id);
   if(linked){out.value=prior?.text??"";hint.value=resume.row?.text??"";hint.disabled=resume.conflict||resume.unavailable;out.disabled=!!result.unavailable}
   if(typeof stars==="number")score.value=String(stars);
   body.append(details);
   save.onclick=async()=>{
     save.disabled=true;
     try{
       const live=await readHead();
       if(live?.id!==r.id||live.rev!==r.rev||linked&&!(await nt.data()).tasks.some(t=>t.id===r.taskId))throw Error();
       if(linked&&!out.disabled&&out.value.trim()&&out.value.trim()!==prior?.text&&(await saveRoundOutcome(r,out.value,prior?.tip)).kind!=="saved")throw Error();
       if(linked&&!hint.disabled&&hint.value.trim()&&hint.value.trim()!==resume.row?.text&&(await setResume(r.taskId,hint.value,resume.row?.id??null)).kind!=="saved")throw Error();
       if(+score.value!==Number(stars??0))await verifiedSet(scoreKey,+score.value);
       message.textContent=tr("已保存","Saved");
       out.disabled=hint.disabled=score.disabled=true;
     }catch{message.textContent=tr("未全部确认，请到日志核对","Check the journal before retrying")}
   };
 };
}

