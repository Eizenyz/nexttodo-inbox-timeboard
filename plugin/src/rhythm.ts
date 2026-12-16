import type { DayStat } from "./ledger";

type Tr=(cn:string,en:string)=>string;
type Format=(ms:number,seconds?:boolean)=>string;

// Use only disjoint, already reconciled totals. Never attribute overlapping time twice.
export function weeklyRows(days:DayStat[],lead:number){
  const weeks:{from:string;to:string;ms:number}[]=[];
  days.forEach(({day,ms},i)=>{
    if(!i||(lead+i)%7===0)weeks.push({from:day,to:day,ms:0});
    const w=weeks[weeks.length-1];
    w.to=day;w.ms+=ms;
  });
  return weeks;
}
export function focusMix(days:DayStat[]){
  const tasks=new Map<string,number>();
  let total=0,active=0,full=0,pending=0;
  for(const s of days){
    total+=s.ms;active+=Number(s.ms>0);full+=s.full;pending+=s.conflictMs;
    for(const [key,ms] of s.tasks)tasks.set(key,(tasks.get(key)??0)+ms);
  }
  return {total,active,full,pending,items:[...tasks].sort((a,b)=>b[1]-a[1])};
}
export function renderRhythm(el:HTMLElement,days:DayStat[]|undefined,lead:number,tr:Tr,format:Format,name:(id:string)=>string,partial:boolean){
  const data=days&&focusMix(days);
  el.hidden=!data?.total;
  if(!days||!data?.total){el.replaceChildren();return}
  const left=tr("月内逐周投入","Weeks in this month");
  const weeks=weeklyRows(days,lead);
  const peak=Math.max(...weeks.map(w=>w.ms));
  const labels=data.items.slice(0,3).map(([id,ms])=>[name(id),ms] as const);
  const signature=JSON.stringify([left,partial,labels,weeks,data.active,data.full,data.pending]);
  // Keep titles out of data attributes. No rendering or persistence of hidden task names.
  if(previous.get(el)===signature&&el.childElementCount)return;
  previous.set(el,signature);
  const frag=document.createDocumentFragment();
  const row=(parent:Node,tag:string,text:string)=>{
    const e=document.createElement(tag);e.textContent=text;parent.appendChild(e);return e
  };
  const heading=row(frag,"header","");
  row(heading,"h2",tr("专注足迹","Focus history"));
  row(heading,"span",(partial?tr("已读 · ","Partial · "):"")+data.active+tr(" 天有记录 · "," active days · ")+data.full+tr(" 个核定番茄"," verified rounds"));
  const groups=row(frag,"div","");groups.className="rhythmGroups";
  const bars=(title:string,lines:readonly (readonly [string,number])[],limit:number)=>{
    const group=row(groups,"div","");
    row(group,"h3",title);
    for(const [text,ms] of lines){
      const box=row(group,"div","");box.className="rhythmLine";
      row(box,"span",text).title=text;
      row(box,"b",ms?format(ms):"—");
      const track=row(box,"i","");track.setAttribute("aria-hidden","true");
      row(track,"i","").style.width=(100*ms/limit)+"%";
    }
  };
  bars(left,weeks.map(w=>[Number(w.from.slice(-2))+(w.from===w.to?"":"–"+Number(w.to.slice(-2)))+tr(" 日",""),w.ms]),peak);
  if(labels.length)bars(tr("投入最多的三项 · 占总时长","Top three · share of total"),labels,data.total);
  if(data.pending)row(frag,"small",tr("归属待核对，未分给事项 · ","Unassigned · ")+format(data.pending,true));
  el.replaceChildren(frag);
}
const previous=new WeakMap<HTMLElement,string>();

