import {DAY,MINUTE,midnight,bjDay,folderIdFromKey} from "./focus";
import {activeSpans,type LedgerRound,type DayStat} from "./ledger";

export type Config={minutes:number;q:number;rounds?:number};
export type SpanStats={ms:number;rounds:number};
export function add<K>(map:Map<K,SpanStats>,k:K,ms:number,rounds:number){
  const old=map.get(k)??{ms:0,rounds:0};
  map.set(k,{ms:old.ms+ms,rounds:old.rounds+rounds});
}
export function aggregate(records: LedgerRound[],now:number,year:number){
  const first=year+"-01-01",last=year+"-12-31";
  const n=(midnight(last)-midnight(first))/DAY+1;
  const counts=new Map<string,SpanStats>(),byDay=new Map<string,Map<string,SpanStats>>();
  function collect(d:string,k:string){
    if(!byDay.has(d))byDay.set(d,new Map());
    add(byDay.get(d)!,k,0,1);
  }
  const yearDays=activeSpans(records,now,last,n,collect).stats;
  const allDays=new Set<string>(),budgetDays:DayStat[]=[];
  // Partition by recorded calendar years instead of assuming a ten-year lifetime.
  const years=new Set<number>();
  for(const r of records){
    const end=r.runs.length%2?now:r.runs[r.runs.length-1];
    const y=Number(bjDay(r.runs[0]).slice(0,4)),z=Number(bjDay(end).slice(0,4));
    if(y<1900||z>2099||z<y)throw Error("Time range");
    for(let a=y;a<=z;a++)years.add(a);
  }
  const sum=(days:DayStat[])=>{
    for(const d of days){
      if(allDays.has(d.day))continue;
      allDays.add(d.day);if(d.spans.length)budgetDays.push(d);
      for(const [k,t] of d.tasks)add(counts,k,t,0);
    }
  };
  sum(yearDays);
  for(const y of years)if(y!==year){
    const end=y+"-12-31";
    sum(activeSpans(records,now,end,(midnight(end)-midnight(y+"-01-01"))/DAY+1,collect).stats);
  }
  for(const row of byDay.values())for(const [id,v] of row)add(counts,id,0,v.rounds);
  return {yearDays,counts,byDay,budgetDays};
}
export function rangeTotals(data:ReturnType<typeof aggregate>,scope:string,project:(id:string)=>string,config:Map<string,Config>){
  const tasks=new Map<string,SpanStats>(),projects=new Map<string,SpanStats>();
  const quad=[0,0,0,0,0];
  let conflict=0,ms=0,rounds=0,days=0;
  for(const d of data.yearDays){
    if(!d.day.startsWith(scope))continue;
    ms+=d.ms;rounds+=d.full;conflict+=d.conflictMs;if(d.ms)days++;
    for(const [id,t] of d.tasks)add(tasks,id,t,0);
    for(const [id,c] of data.byDay.get(d.day)??[])add(tasks,id,0,c.rounds);
  }
  for(const [id,v] of tasks){
    add(projects,project(id),v.ms,v.rounds);
    if(!folderIdFromKey(id))quad[config.get(id)?.q??0]+=v.ms;
  }
  return {tasks,projects,quad,ms,rounds,days,conflict};
}
export function heat(ms:number){
  return !ms?0:ms<30*MINUTE?1:ms<60*MINUTE?2:ms<120*MINUTE?3:4;
}

