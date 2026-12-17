import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const hooks=registerHooks({resolve(s,c,n){
  return n(["./focus","./ledger","./focus-exclusion","./focus-correction","./focus-extra"].includes(s)&&c.parentURL?.endsWith(".ts")?s+".ts":s,c);
}});
const { bjDay }=await import("./src/focus.ts");
const { activeSpans }=await import("./src/ledger.ts");
const { readExclusions, applyExclusions, setRoundExclusion }=await import("./src/focus-exclusion.ts");
const { saveManual, readManual }=await import("./src/focus-backfill.ts");
hooks.deregister();

const M=60000, cut=Date.parse("2026-12-16T00:00:00+08:00"), now=cut+20*60*M, day="2026-12-16";
const old={id:"s-legacy",rev:"old",closed:true,taskId:"a",runs:[cut-15*M,cut+10*M]};
const active={id:"s-active",rev:"running",closed:false,limit:0,taskId:"b",runs:[now-30*M]};
const auto=(id,start,minutes,task="a",limit=0)=>({
  id:"s-"+id,rev:"rev-"+id,closed:true,taskId:task,limit,runs:[start,start+minutes*M]
});
const key=r=>"focus:"+bjDay(r.runs.at(-1))+":"+r.id;
const exkey=(r,t)=>"focus:exclusion:v1:"+r.id+":"+t;
const ak="focus:active:v1";
let db,writes,serial=0,mode,readFails;
const reset=(rows=[],head)=>{db=new Map(rows.map(r=>[key(r),structuredClone(r)]));if(head)db.set(ak,head);writes=[];mode="normal";readFails=new Set()};
const state=(r,source)=>source.rows.find(x=>x.round.id===r.id).state;
const snapshot=async(archives,head)=>applyExclusions(archives,await readExclusions(),head);
const expected=(r,kind)=>assert.equal(r.kind,kind,JSON.stringify(r));
globalThis.nt={id:()=> "test-"+(++serial),storage:{
 async keys(){return [...db.keys()]},
 async get(k){if(readFails.has(k))throw Error("disconnected");return structuredClone(db.get(k))},
 async set(k,v){
  writes.push(k);
  if(mode==="refuse")throw Object.assign(Error("not allowed"),{code:"forbidden"});
  db.set(k,structuredClone(v));
  if(mode==="noack")throw Error("saved but ACK lost");
  if(mode==="unknown")readFails.add(k);
  if(mode==="fork"){
    const other={...v,tip:"other-"+serial,at:v.at+1};
    db.set(k.slice(0,k.lastIndexOf(":")+1)+other.tip,other);
  }
 },
 async remove(){throw Error("never remove audited storage")}
},async apply(){throw Error("native writes forbidden")}};
const onlyAudit=()=>assert.ok(writes.every(k=>k.startsWith("focus:exclusion:v1:")));

reset([old],active);
let data=await snapshot([old],active);assert.equal(state(old,data),"included");
assert.equal(writes.length,0);
expected(await setRoundExclusion(active,true,undefined,now),"ineligible");
expected(await setRoundExclusion({...old,id:"s-ghost"},true,undefined,now),"ineligible");
expected(await setRoundExclusion({...old,id:"s-alleged",source:"manual"},true,undefined,now),"ineligible");
expected(await setRoundExclusion({...old,rev:"older"},true,undefined,now),"ineligible");
let mark=await setRoundExclusion(old,true,undefined,now);expected(mark,"saved");
assert.deepEqual(db.get(key(old)),old);assert.deepEqual(db.get(ak),active);
data=await snapshot([old],active);assert.equal(state(old,data),"excluded");assert.equal(data.records.length,0);
assert.equal(data.rows[0].tip,mark.tip);
assert.deepEqual(activeSpans(data.records,now,day,2).stats.map(s=>[s.ms,s.full]),[[0,0],[0,0]]);
expected(await setRoundExclusion(old,false,undefined,now),"stale");
const restore=await setRoundExclusion(old,false,mark.tip,now);expected(restore,"saved");
data=await snapshot([old],active);assert.equal(state(old,data),"included");
assert.deepEqual(activeSpans(data.records,now,day,2).stats.map(s=>[s.ms,s.full]),[[15*M,0],[10*M,1]]);
assert.ok(db.has(exkey(old,mark.tip))&&db.has(exkey(old,restore.tip)));onlyAudit();

reset([old],{...old});
expected(await setRoundExclusion(old,true,undefined,now),"ineligible");assert.equal(writes.length,0);
reset([old]);mark=await setRoundExclusion(old,true,undefined,now);
const second={...old,rev:"archived-fork",runs:[cut-60*M,cut-35*M]};
db.set(key(second),second);
data=await snapshot([old]);assert.equal(state(old,data),"unavailable");assert.equal(data.records.length,1);
expected(await setRoundExclusion(old,false,mark.tip,now),"ineligible");
db.delete(key(second));db.set(key(old),{...old,rev:"changed"});
data=await snapshot([old]);assert.equal(state(old,data),"unavailable");assert.equal(data.records.length,1);
expected(await setRoundExclusion(old,false,mark.tip,now),"unavailable");
db.set(key(old),old);db.set(ak,{...old});assert.equal(state(old,await snapshot([old])),"unavailable");

reset([old]);
readFails.add(ak);expected(await setRoundExclusion(old,true,undefined,now),"unavailable");assert.equal(writes.length,0);
readFails.clear();mode="refuse";expected(await setRoundExclusion(old,true,undefined,now),"unavailable");
assert.equal(state(old,await snapshot([old])),"included");onlyAudit();
reset([old]);mode="noack";expected(await setRoundExclusion(old,true,undefined,now),"saved");
assert.equal(state(old,await snapshot([old])),"excluded");assert.equal(writes.length,1);
reset([old]);mode="unknown";mark=await setRoundExclusion(old,true,undefined,now);
expected(mark,"unconfirmed");assert.equal(writes.length,1);
assert.equal(state(old,await snapshot([old])),"unavailable");
readFails.clear();assert.equal(state(old,await snapshot([old])),"excluded");
expected(await setRoundExclusion(old,true,undefined,now),"stale");assert.equal(writes.length,1);
reset([old]);mode="fork";mark=await setRoundExclusion(old,true,undefined,now);
expected(mark,"unconfirmed");assert.equal(state(old,await snapshot([old])),"unavailable");assert.equal(writes.length,1);

const morning=auto("reserve",cut+9*60*M,25,"a",25*M);
const D={day,from:"09:00",to:"09:20",taskId:"b"};
reset([morning],active);
assert.equal((await saveManual(D,undefined,now)).kind,"overlap");
mark=await setRoundExclusion(morning,true,undefined,now);expected(mark,"saved");
assert.equal((await saveManual(D,undefined,now)).kind,"saved");
let book=await readManual();assert.equal(book.rounds.length,1);
let stats=activeSpans([...(await snapshot([morning],active)).records,...book.rounds],now,day,1).stats[0];
assert.equal(stats.ms,20*M);assert.equal(stats.full,0);
const correction=await setRoundExclusion(morning,false,mark.tip,now);expected(correction,"saved");
book=await readManual();assert.equal(book.rounds.length,1);
stats=activeSpans([...(await snapshot([morning],active)).records,...book.rounds],now,day,1).stats[0];
assert.equal(stats.ms,25*M);assert.equal(stats.conflictMs,20*M);assert.equal(stats.rawFull,1);assert.equal(stats.full,0);
assert.deepEqual(db.get(key(morning)),morning);assert.deepEqual(db.get(ak),active);

let seed=0x6f728a1d,runs=120;
const rnd=(lim)=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%lim};
for(let k=0;k<runs;k++){
  const rounds=Array.from({length:8},(_,i)=>{
    const start=cut+(rnd(230)-100)*M, fixed=!!rnd(3), length=fixed?25:1+rnd(45);
    return auto("r"+i,start,length,"task-"+rnd(3),fixed?25*M:0);
  });
  reset(rounds);
  const included=new Set(rounds.map(r=>r.id));
  for(const r of rounds)if(rnd(4)!==0){
    const p=await setRoundExclusion(r,true,undefined,now);expected(p,"saved");included.delete(r.id);
    if(rnd(3)===0){expected(await setRoundExclusion(r,false,p.tip,now),"saved");included.add(r.id)}
  }
  const draw=await snapshot([...rounds].reverse());
  const canonical=rounds.filter(r=>included.has(r.id));
  assert.deepEqual(draw.records.map(r=>r.id).sort(),[...included].sort());
  const calculated=activeSpans(draw.records,now,day,2).stats;
  const oracle=[{ms:0,conflictMs:0,full:0},{ms:0,conflictMs:0,full:0}];
  for(let offset=-101;offset<176;offset++){
    const time=cut+offset*M, active=canonical.filter(r=>r.runs[0]<=time&&time<r.runs[1]), packet=oracle[offset<0?0:1];
    if(active.length)packet.ms+=M;
    if(new Set(active.map(x=>x.taskId)).size>1)packet.conflictMs+=M;
  }
  for(const r of canonical)if(r.limit===25*M&&!canonical.some(s=>s!==r&&Math.max(s.runs[0],r.runs[0])<Math.min(s.runs[1],r.runs[1])))
    oracle[r.runs[1]<cut?0:1].full++;
  assert.deepEqual(calculated.map(s=>({ms:s.ms,conflictMs:s.conflictMs,full:s.full})),oracle,"run "+k);
  for(const r of rounds)assert.deepEqual(db.get(key(r)),r);
  onlyAudit();
}
console.log("PASS directed exclusions: eligible archived only; old 25, active and manual intact; cross-day exclude/restore; fork/unreadable/unknown fail closed; manual backfill and restore union.");
console.log("PASS 120 deterministic randomized audit histories, allowed records and 240 day buckets against independent interval occupancy/owner/completion oracle.");
