import {tr,esc} from "./data";
import {type Cycle,type Routine,validRoutine} from "./focus";
import "./flow24.css";
const key="flow24:presets";
const defaults:Routine={name:"",minutes:25,short:5,long:15,rounds:4,tone:0};
const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
let audio:AudioContext|undefined;
export function wakeSound(){
 try{audio??=new AudioContext();void audio.resume().catch(()=>{})}catch{}
}
export function ring(tone=0){
 if(!audio||document.hidden||tone===3)return;
 try{
 const ctx=audio;
 for(const [index,hz] of [[660,880],[523,659,784],[392,523]][tone].entries()){
 const osc=ctx.createOscillator(),vol=ctx.createGain(),start=ctx.currentTime+index*.19;
 osc.frequency.value=hz;osc.connect(vol);vol.connect(ctx.destination);
 vol.gain.setValueAtTime(.0001,start);vol.gain.exponentialRampToValueAtTime(.075,start+.018);vol.gain.exponentialRampToValueAtTime(.0001,start+.48);
 osc.start(start);osc.stop(start+.5);
 }
 }catch{}
}
export function installFlow(box:HTMLElement,getMinutes:()=>number|undefined,setMinutes:(n:number)=>void){
 const host=document.createElement("details");host.className="routine24";
 host.innerHTML=`<summary></summary><div><select aria-label="预设"></select><label>${tr("模式名称","Name")}<input maxlength="28" placeholder="${tr("如：论文精读","Reading")}"></label>
 <div class="flowGrid">${[tr("轮数","Rounds"),tr("短休 / 分","Break"),tr("长休 / 分","Long")].map((k,i)=>'<label>'+k+'<input type="number" min="1" max="'+(i?60:12)+'"></label>').join("")}</div>
 <select aria-label="提示音">${(nt.context.language==="en"?["Bell","Chords","Low","Silent"]:["清亮双音","和弦","低音","关闭前台音"]).map((s,i)=>'<option value="'+i+'">'+s+'</option>').join("")}</select>
 <div class="flowGrid">${[tr("试听","Test"),tr("保存","Save"),tr("删除","Delete")].map(s=>'<button type="button">'+s+'</button>').join("")}</div>
 <p role="status"></p></div>`;
 box.append(host);
 const [profiles,tone]=host.querySelectorAll("select"),[name,rounds,short,long]=host.querySelectorAll("input"),[test,save,del]=host.querySelectorAll("button");
 const msg=host.querySelector("p")!,summary=host.querySelector("summary")!;
 let items:Routine[]=[],raw:unknown,writing=false,dirty=false,seq=0;
 const value=():Routine=>({name:name.value.trim(),minutes:getMinutes()??-1,rounds:+rounds.value,short:+short.value,long:+long.value,tone:+tone.value});
 function label(){
   const r=value();summary.textContent=(r.name||tr("循环与提示音","Cycles & sound"))+" · "+(r.minutes>0?r.rounds+tr(" 轮"," rounds"):tr("单次","Single"));
 }
 function choose(r:Routine,apply:boolean){
   name.value=r.name;rounds.value=String(r.rounds);short.value=String(r.short);long.value=String(r.long);tone.value=String(r.tone);
   if(apply)setMinutes(r.minutes);
   label();
 }
 function fill(i:number,apply:boolean){
   profiles.innerHTML='<option value="-1">'+tr("默认设置","Default")+'</option>'+items.map((s,j)=>'<option value="'+j+'">'+esc(s.name)+' · '+(s.minutes||tr("正计时","Up"))+'</option>').join("");
   profiles.value=String(i);choose(items[i]??defaults,apply);
 }
 const sync=async()=>{
   if(dirty||writing)return;
   const rev=++seq;
   try{
     const doc=await nt.storage.get(key) as {items:Routine[];index:number}|undefined;
     if(dirty||rev!==seq)return;
     if(doc&&(!Array.isArray(doc.items)||!doc.items.every(validRoutine)||!integer(doc.index,-1,doc.items.length-1)))throw Error();
     raw=doc;items=doc?.items??[];fill(doc?.index??-1,false);
   }catch{msg.textContent=tr("无法读取预设","Unavailable")}
 };
 profiles.onchange=()=>{dirty=true;choose(items[+profiles.value]??defaults,true);msg.textContent=""};
 host.oninput=()=>{dirty=true;label()};
 test.onclick=()=>{wakeSound();ring(+tone.value)};
 async function commit(remove:boolean){
   if(writing)return;
   const r=value(),next=items.slice();let i=next.findIndex(a=>a.name===r.name);
   if(remove){
     i=+profiles.value;if(i<0||!await nt.ui.confirm(tr("删除当前预设？","Delete preset?")))return;
     next.splice(i,1);i=-1;
   }else{
     if(!validRoutine(r)||!r.name){msg.textContent=tr("请填名称，轮数 1–12，休息 1–60 分钟","Check name, rounds (1–12) and breaks (1–60)");return}
     if(i>=0&&!await nt.ui.confirm(tr("更新同名预设？","Replace the existing preset?")))return;
     if(i<0)i=next.length;
     if(i>=16){msg.textContent=tr("最多 16 组","16 presets maximum");return}
     next[i]=r;
   }
   writing=true;seq++;
   const doc={items:next,index:i};
   const matches=(a:unknown,b:unknown)=>JSON.stringify(a??null,["items","index","minutes","short","long","rounds","tone","name"])===JSON.stringify(b??null,["items","index","minutes","short","long","rounds","tone","name"]);
   try{
     if(!matches(await nt.storage.get(key),raw))throw Error();
     try{await nt.storage.set(key,doc)}catch{}
     if(!matches(doc,await nt.storage.get(key)))throw Error();
     raw=doc;items=next;dirty=false;fill(i,true);
     const m=i<0?25:r.minutes;
     try{await nt.storage.set("focus:timer-settings:v1",{choice:m===0?"up":m===25?"25":m===50?"50":"custom",minutes:m||25})}
     catch{msg.textContent=tr("预设已存，默认时长保存失败","Preset saved, default duration unavailable");return}msg.textContent=tr("已保存。长休用于最后一轮。","Saved. Long break after last round.");
   }catch{msg.textContent=tr("预设未确认，请重新打开核对","Reopen to verify.")}
   finally{writing=false}
 }
 save.onclick=()=>void commit(false);del.onclick=()=>void commit(true);
 choose(defaults,false);
 return {sync,label,cycle:():Cycle=>{const r=value();if(!validRoutine(r))throw Error("Invalid cycle");return {...r,step:1,rounds:r.minutes?r.rounds:1}}};
}

