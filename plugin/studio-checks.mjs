import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){return n(s.startsWith("./")&&!s.endsWith(".ts")?s+".ts":s,c)}});
const {aggregate,rangeTotals,heat}=await import("./src/studio-data.ts");
const M=60000, at=Date.parse("2025-12-31T23:50:00+08:00");
function round(id,taskId,start,end,limit=25){
 return {id,taskId,rev:id,closed:true,limit:limit*M,runs:[at+start*M,at+end*M]};
}
const cross=round("s-1","a",0,25),prev=round("s-0","a",-60,-35),a=round("s-2","a",60,85),b=round("s-3","b",70,95);
const manual={...round("s-4","c",100,120,0),source:"manual"};
const rows=[cross,cross,prev,a,b,manual,round("s-5","free",135,145,0)];
for(const input of [rows,rows.slice().reverse()]){
 const data=aggregate(input,at+150*M,2026);
 const groups=rangeTotals(data,"2026",id=>id==="free"?id:"lab",new Map([["a",{q:2,minutes:40}],["b",{q:3,minutes:90}]]));
 assert.deepEqual(data.counts.get("a"),{ms:60*M,rounds:2});
 assert.equal(data.yearDays.length,365);assert.equal(groups.days,1);
 assert.equal(groups.ms,80*M);assert.equal(groups.rounds,1);
 assert.equal(groups.conflict,15*M);assert.deepEqual(groups.quad,[30*M,0,25*M,10*M,0]);
 assert.equal(groups.projects.get("lab").ms,55*M);
 assert.equal(groups.quad.reduce((a,b)=>a+b,0)+groups.conflict,groups.ms);
 assert.equal(aggregate(input,at+150*M,2024).yearDays.length,366);
 assert.deepEqual(rangeTotals(data,"2026-01-01",String,new Map()).tasks,groups.tasks);
}
assert.deepEqual([0,1,30,60,120].map(x=>heat(x*M)),[0,1,2,3,4]);
console.log("PASS studio: annual boundaries, duplicates, conflict, manual time, stopwatch, budget denominator, heat levels and quadrant conservation");


