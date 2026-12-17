// Synthetic only. No host, storage, network or clock dependencies.
// Node >=24.16: node ledger-checks.mjs <directory containing ledger.ts & focus.ts>
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const src = resolve(process.argv[2] || "src");
registerHooks({ resolve(name, ctx, next) {
  return next(name === "./focus" ? "./focus.ts" : name, ctx);
}});
const {activeSpans,days} = await import(pathToFileURL(resolve(src,"ledger.ts")));
const {view} = await import(pathToFileURL(resolve(src,"focus.ts")));
const m = 60000, day = 86400000, f = 25*m;
const t = Date.parse("2026-12-16T09:00:00+08:00");
const midnight = Date.parse("2027-01-01T00:00:00+08:00");
const sample = (id,taskId,a,b=a+f) => ({id:"s-"+id,rev:"test",taskId,runs:[a,b],closed:true});
const A = sample("a","Z",t), B = sample("b","A",t), free = sample("f","free",t);
let checks=0;
function invariants(result) {
  for(const d of result.stats){
    assert.equal(d.ms,d.conflictMs + d.freeMs + d.assignedMs);
    assert.equal(d.ms,[...d.tasks.values()].reduce((n,v)=>n+v,0) + d.conflictMs);
    assert.equal(d.freeMs,d.tasks.get("free") ?? 0);
    assert.equal(d.ms,d.spans.reduce((n,s)=>n+s.b-s.a,0));
    assert.equal(d.conflictMs,d.spans.filter(s=>s.conflict).reduce((n,s)=>n+s.b-s.a,0));
    assert.equal(d.overlapMs,d.spans.filter(s=>s.overlap).reduce((n,s)=>n+s.b-s.a,0));
    assert.ok(d.full <= d.rawFull);
    const start=Date.parse(d.day+"T00:00:00+08:00");
    let last=start;
    for(const s of d.spans) {
      assert.ok(last <= s.a && s.a < s.b && s.b <= start + day);
      assert.equal(s.conflict, s.taskId==="");
      if(s.cutBefore) assert.equal(s.a,start);
      if(s.cutAfter) assert.equal(s.b,start+day);
      last=s.b;
    }
  }
}
function compute(rows,now=t+day/2,cursor="2026-12-16",n=7) {
  const before = structuredClone(rows);
  const result = activeSpans(rows,now,cursor,n);
  assert.deepEqual(rows,before);
  assert.deepEqual(result,activeSpans([...rows].reverse(),now,cursor,n));
  if(n===7) assert.deepEqual(days(rows,now,cursor),result.stats);
  invariants(result);
  checks++;
  return result;
}
const get = (...args)=>compute(...args).stats.at(-1);
const totals = d=>[d.ms,d.overlapMs,d.conflictMs,d.freeMs,d.assignedMs,d.rawFull,d.full];
assert.deepEqual(totals(get([])),[0,0,0,0,0,0,0]);
const tie = get([A,B]);
assert.deepEqual(totals(tie),[f,f,f,0,0,2,0]);
assert.equal(tie.tasks.size,0);
assert.deepEqual(tie.spans.map(s=>[s.taskId,s.conflict,s.cutBefore,s.cutAfter]),[["",true,false,false]]);
const partial = get([A,sample("b","A",t+15*m)]);
assert.deepEqual(totals(partial),[40*m,10*m,10*m,0,30*m,2,0]);
assert.deepEqual([...partial.tasks],[["Z",15*m],["A",15*m]]);
assert.deepEqual(partial.spans.map(s=>[s.a-t,s.b-t,s.conflict,s.cutBefore,s.cutAfter]),
    [[0,15*m,false,false,false],[15*m,25*m,true,false,false],[25*m,40*m,false,false,false]]);
assert.deepEqual(totals(get([A,sample("b","A",t+f)])),[2*f,0,0,0,2*f,2,2]);
assert.deepEqual(totals(get([A,sample("b","A",t+f-1)])),[2*f-1,1,1,0,2*f-2,2,0]);
const same = get([A,{...B,taskId:"Z"}]);
assert.deepEqual(totals(same),[f,f,0,0,f,2,0]);
assert.equal(same.tasks.get("Z"),f);
assert.ok(same.spans[0].overlap && !same.spans[0].conflict);
assert.deepEqual(totals(get([free])),[f,0,0,f,0,1,1]);
assert.deepEqual(totals(get([A,free])),[f,f,f,0,0,2,0]);
assert.deepEqual(totals(get([A,B,free])),[f,f,f,0,0,3,0]);
assert.equal(get([sample("gone","hidden-task",t)]).tasks.get("hidden-task"),f);
const head = {...A,closed:false,runs:[t],rev:"active"};
assert.deepEqual(get([A,head,{...A,rev:"final",restUntil:t+27*m}]),get([A]));
assert.equal(get([head],t+1500).ms,1500);
assert.equal(get([head],t+1500).spans[0].running,true);
assert.equal(get([head],t-1).ms,0);
assert.ok(view(head,t-1).clockError);
assert.deepEqual(totals(get([A,{...A}])),[f,0,0,0,f,1,1]);
const bad=get([A,{...A,taskId:"changed"}]);
assert.deepEqual(totals(bad),[f,0,f,0,0,1,0]);
assert.deepEqual(bad.duplicateConflictIds,["s-a"]);
assert.ok(bad.spans[0].identityConflict && bad.hasConflict);
const fork=get([A,sample("a","Z",t+f)]);
assert.deepEqual(totals(fork),[2*f,0,2*f,0,0,1,0]);
assert.deepEqual(fork.duplicateConflictIds,["s-a"]);
const conflict = compute([A,sample("a","Z",t+day)],t+2*day,"2026-12-17");
assert.deepEqual(conflict.unplacedFullIds,["s-a"]);
assert.equal(conflict.stats.reduce((n,d)=>n+d.rawFull,0),0);
assert.equal(conflict.stats.reduce((n,d)=>n+d.conflictMs,0),2*f);
const collision = get([A,{...A,source:"other",taskId:"A"}]);
assert.deepEqual(totals(collision),[f,f,f,0,0,2,0]);
assert.deepEqual(collision.duplicateConflictIds,[]);
const slot = {key:"slot-01",day:"2026-12-16",from:"09:00",to:"09:25"};
const staged={...A,stage:slot};
assert.equal(get([staged,{...A,stage:{...slot,key:"slot-02"}}]).conflictMs,f);
assert.equal(get([staged,{...A,stage:{to:slot.to,from:slot.from,day:slot.day,key:slot.key}}]).conflictMs,0);
const paused={...A,runs:[t,t+4*m,t+6*m,t+11*m,t+17*m,t+33*m]};
assert.deepEqual(totals(get([paused,sample("pause","A",t+4*m,t+6*m)])),[27*m,0,0,0,27*m,1,1]);
assert.deepEqual(get([paused]).spans.map(s=>s.part),[0,1,2]);
const dec=sample("d","Z",midnight-10*m);
const end=sample("e","A",midnight-f);
const pair = compute([dec],midnight+day,"2027-01-01").stats.slice(-2);
assert.deepEqual(pair.map(d=>[d.day,d.ms,d.full,d.spans[0].cutBefore,d.spans[0].cutAfter]),
  [["2026-12-31",10*m,0,false,true],["2027-01-01",15*m,1,true,false]]);
const exact = compute([end],midnight+day,"2027-01-01").stats.slice(-2);
assert.deepEqual(exact.map(d=>[d.ms,d.rawFull,d.full]),[[f,0,0],[0,1,1]]);
assert.equal(exact[0].spans[0].cutAfter,false);
const month = compute([dec,end],midnight+day,"2026-12-31",31).stats;
assert.equal(month[0].day,"2026-12-01");
assert.deepEqual(totals(month[30]),[f,10*m,10*m,0,15*m,0,0]);
const jan = get([dec,end],midnight+day,"2027-01-01",1);
assert.deepEqual(totals(jan),[15*m,0,0,0,15*m,2,0]);
const long = {...dec,runs:[midnight-12*day,midnight-12*day+m,midnight,midnight+24*m]};
assert.deepEqual(totals(get([long,sample("old","else",midnight-12*day)],midnight+day,"2027-01-01")),
  [24*m,0,0,0,24*m,1,0]);
const split=get([sample("d","Z",midnight-1,midnight+1)],midnight+day,"2027-01-01");
assert.equal(split.ms,1); assert.equal(split.spans[0].cutBefore,true);
assert.throws(()=>activeSpans([],t,"2026-02-31"),RangeError);
assert.throws(()=>activeSpans([],t,"2026-01-01",0),RangeError);
const directed=checks;
console.log("PASS",directed,"directed reductions, both orders, input immutability, source/forks, clocks, free, unavailable task, pauses, overlap, exact date and year boundary.");

// Independent O(E*N) reference: no mutable active set, no calls to view/ledger;
// classify elementary cells by direct containment, full rounds by pairwise
// interval intersection. Generator uses distinct valid closed sessions.
function oracle(rows,lower) {
  const upper=lower+day, cuts = new Set([lower,upper]);
  const pieces = rows.flatMap(r=>r.runs.flatMap((a,i)=>{
    if(i%2) return [];
    const b=r.runs[i+1];
    if(a>lower&&a<upper)cuts.add(a);
    if(b>lower&&b<upper)cuts.add(b);
    return [{id:r.id,task:r.taskId,a,b}];
  }));
  const pts=[...cuts].sort((a,b)=>a-b);
  const owners=new Map();
  let ms=0,overlap=0,dispute=0,unlinked=0,full=0,raw=0;
  for(let i=1;i<pts.length;i++){
    const l=pts[i-1],r=pts[i],delta=r-l;
    const hit=pieces.filter(p=>p.a<=l && p.b>=r);
    if(!hit.length)continue;
    ms+=delta;
    if(hit.length>1)overlap+=delta;
    if(hit.some(p=>p.task!==hit[0].task))dispute+=delta;
    else {
      const k=hit[0].task;
      if(k==="free")unlinked+=delta;
      owners.set(k,(owners.get(k)??0)+delta);
    }
  }
  for(const row of rows) {
    const own=pieces.filter(p=>p.id===row.id);
    const finish=own.at(-1).b;
    if(finish<lower||finish>=upper||own.reduce((n,p)=>n+p.b-p.a,0)!==f)continue;
    raw++;
    if(!own.some(p=>pieces.some(q=>p.id!==q.id&&p.a<q.b&&q.a<p.b)))full++;
  }
  return {totals:[ms,overlap,dispute,unlinked,ms-dispute-unlinked,raw,full],tasks:[...owners].sort()};
}
let seed=0x4a6e5231;
const pick=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
for(let k=0;k<500;k++) {
  const rows = Array.from({length:pick(15)}, (_,i)=>{
    const a=midnight+(pick(101)-50)*m+(pick(2)?0:pick(3000));
    const duration=pick(3)?f:1+pick(f-1);
    const rec=sample(String(i),["A","B","C","free"][pick(4)],a,a+duration);
    if(duration>1&&pick(3)===0){
      const split=a+1+pick(duration-1),pause=pick(45)*m;
      rec.runs=[a,split,split+pause,a+duration+pause];
    }
    return rec;
  });
  const dedupeRows = rows.concat(rows.filter(()=>pick(4)===0).map(r=>({...r,rev:"archive"})));
  const {stats}=compute(dedupeRows,midnight+day,"2027-01-01",2);
  for(let i=0;i<2;i++) {
    const d=stats[i], expected=oracle(rows,midnight+(i-1)*day);
    assert.deepEqual({totals:totals(d),tasks:[...d.tasks].sort()},expected,"random case "+k+" day "+i);
  }
}
console.log("PASS 500 fixed-seed 0x4a6e5231 randomized histories, 1000 day buckets, independent interval-cell and pairwise oracle, duplicate retrieval and reversal.");
