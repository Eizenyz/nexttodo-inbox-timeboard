
import {DAY,focusOwnerKey,view} from "./focus";
import type {Interval,LedgerRound} from "./ledger";
export const axisModes=["all","morning","afternoon","evening"] as const;
export type AxisMode=typeof axisModes[number];
export type AxisWindow={start:number;end:number};
const aliases:Record<AxisMode,readonly [number,number]>={all:[0,24],morning:[0,12],afternoon:[12,18],evening:[18,24]};
export function axisWindow(base:number,mode:AxisMode):AxisWindow{
 const [a,b]=aliases[mode];return {start:base+a*3600000,end:base+b*3600000};
}
export function inAxis(s:{a:number;b:number},w:AxisWindow){
 const a=Math.max(s.a,w.start),b=Math.min(s.b,w.end);
 return a<b?{a,b}:undefined;
}
export type JournalRow297={parts:Interval[];group?:{id:string;focus:number;pause:number;running:boolean;paused:boolean}};
/** Compact only complete, single-owner, same-day timer facts. The authoritative
 raw projection is used to distinguish real pauses from clipping or a dispute. */
export function groupedRounds297(parts:readonly Interval[],records:readonly LedgerRound[],base:number,now:number):JournalRow297[]{
 const byId=new Map<string,Interval[]>(),known=new Map<string,LedgerRound>();
 const ambiguous=new Set<string>(),groups=new Map<string,JournalRow297>();
 for(const r of records)if(!r.source){
   if(known.has(r.id)){ambiguous.add(r.id);continue}
   known.set(r.id,r);
 }
 for(const part of parts){
   if(!part.id||!/^s-[\w-]+$/.test(part.id)||part.source)continue;
   const all=byId.get(part.id)??[];all.push(part);byId.set(part.id,all);
 }
 for(const [id,g] of byId){
   const record=known.get(id);
   if(g.length<2||!record||ambiguous.has(id)||record.runs[0]<base||g.some(p=>p.cutBefore||p.cutAfter||p.conflict||p.overlap||p.identityConflict||focusOwnerKey(p)!==focusOwnerKey(record)))continue;
   const state=view(record,now),positive: {a:number;b:number}[]=[];
   if(state.spans.at(-1)!>base+DAY||state.mode==="paused"&&now>=base+DAY||state.clockError)continue;
   for(let i=0;i+1<state.spans.length;i+=2){
     const a=state.spans[i],b=state.spans[i+1];if(b>a)positive.push({a,b});
   }
   if(positive.length!==g.length||g.some((p,i)=>p.a!==positive[i].a||p.b!==positive[i].b))continue;
   const focus=g.reduce((m,p)=>m+p.b-p.a,0);
   // Use authoritative endpoints, including a zero-length interval after a
   // legitimate resume. Never count gaps introduced by calendar clipping.
   let pause=0;
   for(let i=1;i+1<record.runs.length;i+=2)pause+=record.runs[i+1]-record.runs[i];
   if(state.mode==="paused")pause+=Math.max(0,Math.min(now,base+DAY)-record.runs.at(-1)!);
   groups.set(id,{parts:g,group:{id,focus,pause,running:state.mode==="running",paused:state.mode==="paused"}});
 }
 const done=new Set<string>(),rows:JournalRow297[]=[];
 for(const part of parts){
   const group=!part.source&&groups.get(part.id);
   if(!group){rows.push({parts:[part]});continue}
   if(!done.has(part.id)){done.add(part.id);rows.push(group)}
 }
 return rows;
}
