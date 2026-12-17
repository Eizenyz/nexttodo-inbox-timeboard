import {DAY,MINUTE,bjDay,checkedHistory,midnight,readHead} from "./focus";
import {activeSpans} from "./ledger";
import {union,type Span} from "./focus-calendar";
import {readManual} from "./focus-backfill";
import {applyExclusions,readExclusions} from "./focus-exclusion";
import {projectCorrections,readCorrections} from "./focus-correction";
import {dateOf,plus,tr} from "./data";

type Snapshot={spans:Span[];millis:number;clockShift?:true};
const empty={spans:[],millis:0};
async function readActual(day:string):Promise<Snapshot>{
 const a=new Date(day+"T00:00:00").getTime(), b=new Date(plus(day,1)+"T00:00:00").getTime();
 // The day grid is wall time and has 24 fixed hour rows. Don't misalign a DST day.
 if(b-a!==DAY)return {...empty,clockShift:true};
 if(day>dateOf(new Date()))return empty;
 const first=bjDay(a), last=bjDay(b-1);
 const head=await readHead();
 const [hist,manual,mask]=await Promise.all([checkedHistory(first,head),readManual(),readExclusions()]);
 const counted=applyExclusions(hist.records,mask,head);
 if(hist.unavailable||manual.unavailable||manual.conflicts||counted.unavailable)throw Error("Journal incomplete");
 const input=[...counted.records,...manual.rounds,...(head?[head]:[])];
 const corrections=await readCorrections(input);
 if(corrections.partial)throw Error("Journal corrections incomplete");
 const now=Date.now(), books=activeSpans(projectCorrections(input,corrections,now),now,last,1+(midnight(last)-midnight(first))/DAY);
 const end=Math.min(b,now);
 const spans=union(books.stats.flatMap(r=>r.spans.map(x=>({a:Math.max(a,x.a),b:Math.min(end,x.b)}))));
 return {spans:spans.map(x=>({a:(x.a-a)/MINUTE,b:(x.b-a)/MINUTE})),millis:spans.reduce((sum,x)=>sum+x.b-x.a,0)};
}
function human(ms:number){
 const total=Math.floor(ms/1000), h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60;
 return (h?h+tr(" 小时 ","h "):"")+(m?m+tr(" 分钟 ","m "):"")+(s?s+tr(" 秒","s"):"")||tr("不足 1 秒","<1s");
}
export function actualTrack(toggle:HTMLButtonElement,track:HTMLElement,summary:HTMLElement,px:number){
 let enabled=false,day:string|undefined,serial=0,delay:number|undefined;
 const clear=()=>track.replaceChildren();
 const say=(value:string)=>{if(summary.textContent!==value)summary.textContent=value};
 const shell=()=>{
   toggle.textContent=tr("实际专注","Actual focus");
   toggle.setAttribute("aria-label",tr("显示实际专注","Show actual focus"));
   toggle.title=tr("在日历侧边显示实际专注，不占用排程空档","Show a read-only track of actual focus beside the schedule.");
   toggle.setAttribute("aria-pressed",String(enabled));
   toggle.hidden=!day;
   track.hidden=summary.hidden=!day||!enabled;
 };
 const refresh=async(n:number,d:string)=>{
   if(n!==serial||!enabled||day!==d)return;
   try{
     const result=await readActual(d);
     if(n!==serial||!enabled||day!==d)return;
     const parts=result.spans.map(x=>{
       const bar=document.createElement("span");
       bar.className="actualSpan2911";
       bar.style.top=x.a*px+"px";bar.style.height=Math.max(2,(x.b-x.a)*px)+"px";
       return bar;
     });
     track.replaceChildren(...parts);
     if(result.clockShift)say(tr("当天有时钟切换，实际时间请在专注日志查看。","This day has a wall-clock transition. See the focus journal for actual times."));
     else if(!parts.length)say(tr("当天没有实际专注记录","No actual focus recorded for this day"));
     else say(tr("右侧细线：实际专注 · ","Right-hand marks: actual focus · ")+human(result.millis).trim());
   }catch{
     if(n!==serial)return;
     clear();say(tr("暂未核对完整的实际专注记录，可关闭后重试。","Actual focus could not be verified. Toggle off and on to retry."));
   }
 };
 const request=()=>{
   clearTimeout(delay);const n=++serial,d=day;
   if(enabled&&d)delay=window.setTimeout(()=>void refresh(n,d),170);
 };
 toggle.onclick=()=>{
   if(!day)return;
   enabled=!enabled;shell();clear();
   if(enabled)say(tr("正在读取实际专注…","Reading actual focus…"));else say("");
   request();
 };
 return {
   update(d:string|undefined){
     if(day===d){shell();return}
     day=d;shell();clear();
     if(day&&enabled)say(tr("正在读取实际专注…","Reading actual focus…"));else say("");
     request();
   },
   invalidate(){if(day&&enabled)request()}
 };
}
