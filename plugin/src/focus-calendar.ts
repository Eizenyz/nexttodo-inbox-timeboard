import {DAY,bjDay,midnight} from "./focus";
import {dayIntervals, type Board} from "./data";
import type {Plans} from "./meta";
import type {DayStat} from "./ledger";

export type Span={a:number;b:number};
export type Comparison={ms:number;inside?:number;outside?:number;planned?:number};
const MINUTE=60_000;

export function monthWindow(month:string){
  if(!/^\d{4}-\d{2}$/.test(month)||bjDay(midnight(month+"-01")).slice(0,7)!==month)throw new RangeError("Bad month");
  const first=month+"-01",start=midnight(first);
  const after=new Date(start+8*3600_000);after.setUTCMonth(after.getUTCMonth()+1);
  const end=after.getTime()-8*3600_000;
  return {first,last:bjDay(end-DAY),count:(end-start)/DAY,lead:(new Date(start+8*3600_000).getUTCDay()+6)%7};
}
export const stepMonth=(m:string,n:-1|1)=>n===1?bjDay(midnight(monthWindow(m).last)+DAY).slice(0,7):bjDay(midnight(monthWindow(m).first)-DAY).slice(0,7);

export function union(input:readonly Span[]):Span[]{
  const out:Span[]=[];
  for(const {a,b} of input.filter(p=>Number.isSafeInteger(p.a)&&Number.isSafeInteger(p.b)&&p.a<p.b).sort((x,y)=>x.a-y.a||x.b-y.b)){
    const last=out.at(-1);
    if(last&&a<=last.b)last.b=Math.max(last.b,b);
    else out.push({a,b});
  }
  return out;
}
const measure=(spans:readonly Span[])=>spans.reduce((n,p)=>n+p.b-p.a,0);
export function intersection(a:readonly Span[], b:readonly Span[]){
  let i=0,j=0,ms=0;
  while(i<a.length&&j<b.length){
    const x=a[i],y=b[j];ms+=Math.max(0,Math.min(x.b,y.b)-Math.max(x.a,y.a));
    if(x.b<=y.b)i++;else j++;
  }
  return ms;
}
export function timedPlan(b:Board,visible:Plans,day:string){
  const base=midnight(day);
  return union(dayIntervals(b.tasks.values(),day,visible).map(p=>{
    return {a:base+MINUTE*p.start,b:base+MINUTE*p.end};
  }).filter(p=>base<=p.a&&p.b<=base+DAY));
}
export function compare(stat:DayStat, windows:Span[]|undefined, exact:boolean):Comparison{
  if(!windows)return {ms:stat.ms};
  const planned=measure(windows);
  if(!exact)return {ms:stat.ms,planned};
  // The ledger gives pairwise-disjoint spans, including unattributed overlaps.
  // Clock intersection is not an attribution or completion test.
  const inside=intersection(stat.spans,windows);
  return {ms:stat.ms,planned,inside,outside:stat.ms-inside};
}
export function combine(rows:readonly Comparison[]):Comparison{
  let ms=0,p=0,i=0,o=0,hasPlan=true,exact=true;
  for(const day of rows){
    ms+=day.ms;
    if(day.planned===undefined)hasPlan=false;else p+=day.planned;
    if(day.inside===undefined||day.outside===undefined)exact=false;else{i+=day.inside;o+=day.outside}
  }
  return {ms,planned:hasPlan?p:undefined,inside:exact&&hasPlan?i:undefined,outside:exact&&hasPlan?o:undefined};
}