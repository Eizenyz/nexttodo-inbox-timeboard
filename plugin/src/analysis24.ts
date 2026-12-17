import {MINUTE,DAY,midnight,bjDay,view,focusOwnerKey} from "./focus";
import {intersection,union} from "./focus-calendar";
import type {DayStat,LedgerRound} from "./ledger";
export type Block={a:number;b:number;taskId:string};
export const length=(s:Block[])=>union(s).reduce((v,r)=>v+r.b-r.a,0);
export function compare24(day:DayStat,blocks:Block[]){
 const plan=union(blocks), owners=new Map<string,Block[]>();
 for(const b of blocks){
   const acc=owners.get(b.taskId)??[];acc.push(b);owners.set(b.taskId,acc);
 }
 const relevant=new Map([...owners].map(([k,v])=>[k,union(v)]));
 let same=0,shift=0,outside=0,unknown=0;
 for(const s of day.spans){
   const inside=intersection([s],plan);
   outside+=s.b-s.a-inside;
   if(s.conflict||s.taskId==="free"){unknown+=inside;continue}
   const match=intersection([s],relevant.get(s.taskId)??[]);
   same+=match;shift+=inside-match;
 }
 return {same,shift,unknown,outside,blank:length(blocks)-same-shift-unknown};
}
export function insights24(days:DayStat[],rounds:LedgerRound[],scope:string,now:number,annotations:Map<string,number>){
 const grid=Array<number>(168).fill(0),causes=Array<number>(9).fill(0);
 let count=0,work=0,longest=0,interrupt=0,pause=0,ratings=0,sum=0;
 const scored=new Set<string>();
 for(const d of days){
   if(!d.day.startsWith(scope))continue;
   const base=midnight(d.day),idx=((new Date(base+8*3600000).getUTCDay()+6)%7)*24;
   for(const s of d.spans){
     for(let h=Math.floor((s.a-base)/3600000);base+h*3600000<s.b&&h<24;h++){
       const t=base+h*3600000;
       grid[idx+h]+=Math.min(s.b,t+3600000)-Math.max(s.a,t);
     }
     if(s.id&&!s.conflict&&s.source!=="manual")scored.add(s.id);
   }
 }
 const identities=new Map<string,LedgerRound>();
 const bad=new Set<string>();
 for(const r of rounds){
   if(r.source==="manual")continue;
   const prior=identities.get(r.id);
   if(prior&&(focusOwnerKey(prior)!==focusOwnerKey(r)||JSON.stringify(view(prior,now).spans)!==JSON.stringify(view(r,now).spans)))bad.add(r.id);
   identities.set(r.id,r);
 }
 const filtered=days.filter(d=>d.day.startsWith(scope));
 const begin=filtered.length?midnight(filtered[0].day):now;
 const end=filtered.length?midnight(filtered.at(-1)!.day)+DAY:now;
 // Only connected, unambiguous automatic intervals. Manual entries don't imply a focus streak.
 for(const d of days)for(const s of d.spans)if(s.overlap||s.conflict){
   for(const [id,r] of identities)if(r.runs[0]<s.b&&view(r,now).spans.at(-1)!>s.a){
     const spans=view(r,now).spans;
     if(spans.some((x,i)=>i%2===0&&x<s.b&&spans[i+1]>s.a))bad.add(id);
   }
 }
 for(const [id,r] of identities){
   if(bad.has(id))continue;
   const v=view(r,now),sp=v.spans;
   const score=annotations.get("flow24:score:"+id);
   if((scored.has(id)||r.closed&&sp.at(-1)===begin&&v.elapsed>0)&&score&&score<=5&&bjDay(sp.at(-1)!).startsWith(scope)){sum+=score;ratings++}
   for(let i=0;i<sp.length;i+=2){
     const t=Math.min(end,sp[i+1])-Math.max(begin,sp[i]);
     if(t>0){count++;work+=t;longest=Math.max(longest,t)}
     const stop=sp[i+1],resume=sp[i+2];
     if(resume>stop&&resume>begin&&stop<end){
       
       const reason=annotations.get("flow24:pause:"+id+":"+(i+2))??0;
       if(reason===99)continue;
       pause+=Math.min(end,resume)-Math.max(begin,stop);if(stop<begin)continue;interrupt++;
       causes[reason>=0&&reason<9?reason:0]++;
     }
   }
 }
 return {grid,causes,interrupt,pause,mean:count?work/count:0,longest,ratings,rating:ratings?sum/ratings:0,equiv:Math.round(grid.reduce((a,b)=>a+b,0)/(25*MINUTE)*100)/100};
}
