import {registerHooks} from "node:module";
import assert from 'node:assert/strict';
registerHooks({resolve(s,c,n){return n(s.startsWith('./')&&!s.endsWith('.ts')?s+'.ts':s,c)}});
const {activeSpans}=await import('./src/ledger.ts');
const {compare24,insights24}=await import('./src/analysis24.ts');
const {midnight,MINUTE:M,DAY,change,view,restMins,following}=await import('./src/focus.ts');
const base=midnight("2026-12-16");
const runs=(id,taskId,...ts)=>({id,taskId,closed:true,rev:'r',limit:0,runs:ts.map(n=>base+n*M)});
const a=runs('s-a','A',540,552,557,570),b=runs('s-b','B',570,600),c=runs('s-c','free',600,635);
const now=base+DAY;
const d=activeSpans([a,b,c],now,"2026-12-16",1).stats[0];
const plan=(id,i,j)=>({taskId:id,a:base+i*M,b:base+j*M});
const cmp=compare24(d,[plan('A',540,610),plan('A',540,560)]);
assert.deepEqual(Object.values(cmp).map(n=>n/M),[25,30,10,25,5]);
const stat=insights24([d],[a,b,c],"2026",now,new Map([["flow24:pause:s-a:2",3],["flow24:score:s-a",5]]));
assert.equal(stat.interrupt,1);assert.equal(stat.pause,5*M);assert.equal(stat.rating,5);assert.equal(stat.causes[3],1);
assert.equal(stat.grid[2*24+9],55*M);assert.equal(stat.grid[2*24+10],35*M);assert.equal(stat.equiv,3.6);
let seed=370;
const rand=()=>((seed=seed*48271%2147483647)%100);
for(let i=0;i<300;i++){
 const input=Array.from({length:9},(_,k)=>{const n=rand();return runs("s-"+k,["A","B","free"][k%3],n,n+rand()%22)});
 const p=Array.from({length:8},(_,k)=>{const n=rand();return plan(k%2?"A":"B",n,n+rand()%20)});
 const s=activeSpans(input,now,d.day,1).stats[0];
 const ref=[0,0,0,0,0];
 for(let t=base;t<base+125*M;t+=M){
  const actual=new Set(input.filter(r=>r.runs[0]<=t&&r.runs[1]>t).map(r=>r.taskId));
  const jobs=new Set(p.filter(v=>v.a<=t&&v.b>t).map(r=>r.taskId));
  if(!actual.size){if(jobs.size)ref[4]++;continue}
  const x=[...actual][0];ref[!jobs.size?3:actual.size>1||x==="free"?2:jobs.has(x)?0:1]++;
 }
 assert.deepEqual(Object.values(compare24(s,p)).map(n=>n/M),ref);
 assert.equal(insights24([s],input,"2026",now,new Map()).grid.reduce((s,x)=>s+x,0),s.ms);
}
const cy={step:1,minutes:7,short:2,long:9,rounds:2,tone:0,name:"example"};
const h={...a,limit:7*M,runs:[base,base+7*M],cycle:cy};
assert.equal(restMins(h),2);
assert.equal(view(change(h,"rest",now,"rr"),now).rest,2*M);
const next=following(h);
assert.equal(next.cycle.step,2);assert.equal(restMins(next),9);
console.log("PASS 300 randomized dual-track minute-by-minute oracles, continuity, hourly conservation and cycles");

