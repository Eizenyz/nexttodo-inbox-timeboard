import {dualTimeline} from "./dual24";
import {DAY,bjDay,midnight} from "./focus";
import {activeSpans,type DayStat,type LedgerRound} from "./ledger";
import {monthWindow,timedPlan,compare,combine,type Span} from "./focus-calendar";
import type {Board} from "./data";
import type {Plans} from "./meta";

type Tr=(zh:string,en:string)=>string;
const zero=(day:string):DayStat=>({day,spans:[],ms:0,tasks:new Map(),assignedMs:0,freeMs:0,conflictMs:0,overlapMs:0,full:0,rawFull:0,hasConflict:false,duplicateConflictIds:[]});
const escape=(s:string)=>s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
export function focusInsights(tr:Tr, duration:(ms:number,seconds?:boolean)=>string){
  const el=(id:string)=>document.getElementById(id)!;
  let board:Board|undefined, plans:Plans|undefined, incomplete=0;
  const timeline=dualTimeline();
  const cache=new Map<string,Span[]>();
  const rendered=new Map<string,string>();
  const set=(id:string,value:string)=>{
    if(rendered.get(id)===value)return;
    rendered.set(id,value);el(id).innerHTML=value;
  };
  const text=(id:string,value:string)=>{if(el(id).textContent!==value)el(id).textContent=value};
  const windows=(day:string)=>{
    if(!board||!plans)return;
    let w=cache.get(day);
    if(!w){w=timedPlan(board,plans,day);cache.set(day,w)}
    return w;
  };
  const queryExact=(actual:boolean)=>actual&&!!plans&&!incomplete;
  function label(coverage:boolean){
    if(!plans)return tr("当前计划未能核对；未将它按 0 计算。","Current plans are unavailable; not interpreted as zero.");
    const limitations=tr("仅比较当前可见时段，重叠只算一次。改期或完成会改变历史计划对比。","Readable timed blocks only, counted once when they overlap. Edits or completed tasks can change past comparisons; this is not a plan snapshot.");
    if(incomplete)return tr("有 "+incomplete+" 条定时计划无法核对；仅显示已读计划，不计算计划内/外。","Some timed plans are unavailable; showing readable plans only and withholding inside/outside.")+" "+limitations;
    return (coverage?"":tr("有实际记录尚未核对，不显示计划内/外。","Some actual records are unconfirmed; inside/outside is withheld.")+" ")+limitations;
  }
  const metric=(kind:string,title:string,value:number|undefined)=>'<div class="insightMetric '+kind+'"><span>'+title+'</span><strong>'+
    (value===undefined?"—":duration(value,true))+'</strong></div>';
  const plain=(v:number|undefined)=>v===undefined?"—":v===0?"":v<60_000?"<1":String(Math.floor(v/60_000));
  const insideLabel=()=>tr("落在计划时段内","Inside today’s plan");
  const outsideLabel=()=>tr("落在计划时段外","Outside the plan");
  const planLabel=()=>incomplete?tr("已读计划时长","Readable plan time"):tr("当前可见计划","Current plan");
  const interpret=()=>tr("按钟点比较，与完成率无关。","Clock overlap is not a task-completion rate.");
  function day(stat:DayStat|undefined,d:string,exact:boolean){
    timeline(stat,d,exact,board,plans,incomplete);
    const c=compare(stat??zero(d),windows(d),queryExact(exact)); 
    set("dayCompare",metric("plan",planLabel(),c.planned)+metric("inside",insideLabel(),c.inside)+metric("outside",outsideLabel(),c.outside));
    text("dayPlanNote",label(exact)+" "+interpret());
    const preview=c.planned===undefined?tr("尚未核对","Not verified"):
      (incomplete?tr("已读计划 ","Readable plan "):tr("当前计划 ","Current plan "))+duration(c.planned,true)+
      (c.inside===undefined?"":tr(" · 计划时段内 "," · Time inside plan ")+duration(c.inside,true));
    text("planPreview27",preview);
  }
  function month(key:string,today:string,now:number,record:readonly LedgerRound[]|undefined,exact:boolean){
    const span=monthWindow(key);
    const stats=record?activeSpans(record,now,span.last,span.count).stats:
      Array.from({length:span.count},(_,i)=>zero(bjDay(midnight(span.first)+i*DAY)));
    const values=stats.map(s=>compare(s,windows(s.day),queryExact(exact)));
    const total=combine(values);
    set("monthTotals",metric("actual",exact?tr("已计时","Logged focus"):tr("已读实际","Readable focus"),record?total.ms:undefined)+
      metric("plan",planLabel(),total.planned)+metric("inside",insideLabel(),record?total.inside:undefined)+metric("outside",outsideLabel(),record?total.outside:undefined));
    const h=tr("一 二 三 四 五 六 日","Mon Tue Wed Thu Fri Sat Sun").split(" ");
    set("monthHeaders",h.map(s=>'<span>'+s+'</span>').join(""));
    const cells=stats.map((s,index)=>{
      const v=values[index],actual=plain(record?v.ms:undefined),planned=plain(v.planned),num=+s.day.slice(-2);
      const aria=s.day+" · "+tr("实际 ","Logged ")+(record?duration(v.ms,true):tr("不可用","Unavailable"))+" · "+
        tr("计划 ","Plan ")+(v.planned===undefined?tr("不可用","Unavailable"):duration(v.planned,true));
      return '<button type="button" data-heat="'+(!record||!v.ms?0:v.ms<1800000?1:v.ms<3600000?2:v.ms<7200000?3:4)+'" data-month-day="'+s.day+'"'+(s.day===today?' aria-current="date"':'')+' aria-label="'+escape(aria)+'">'+
        '<time datetime="'+s.day+'">'+num+'</time><span class="cellActual">'+(actual?escape(actual):'&nbsp;')+'</span>'+
        '<span class="cellPlan">'+(planned?escape(planned):'&nbsp;')+'</span></button>';
    });
    set("monthDays",'<span class="monthBlank" aria-hidden="true"></span>'.repeat(span.lead)+cells.join(""));
    text("monthPlanNote",label(exact)+" "+interpret());
    text("monthLegend",tr("上：计时分钟 · 下：计划分钟 · 颜色越深投入越多 · 点日期看明细","Minutes · Logged above, planned below · Darker means more logged time"));
    const disputed=stats.some(s=>s.conflictMs||s.duplicateConflictIds.length);
    el("monthConflict").hidden=!disputed;
    text("monthConflict",tr("有重叠归属待核对；重叠时间没有重复计入。","Some time needs attribution review; overlaps were counted only once."));
    return record?stats:undefined;
  }
  return {usePlan:(b?:Board,p?:Plans,n=0)=>{board=b;plans=p;incomplete=n;cache.clear()},day,month};
}
