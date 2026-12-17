// Pure timing and fault injection. node --experimental-strip-types focus-engine-checks.mjs
import assert from "node:assert/strict";
import {activeKey,FOCUS,DAY,submit,readHead,checkedHistory,view,ClockChanged,FocusConflict} from "./src/focus.ts";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,n){return n(s==="./focus"?"./focus.ts":s,c)}});
const {days}=await import("./src/ledger.ts");
async function history(date){const r=await checkedHistory(date);assert.equal(r.unavailable,0);return r.records}
const values=new Map();let seq=0,badWrite=()=>false,postWrite=()=>false;
globalThis.nt={id:()=>"fixture-"+ ++seq,storage:{
  get:async key=>structuredClone(values.get(key)),keys:async()=>[...values.keys()],
  set:async(k,v)=>{if(badWrite(k))throw Error("no space");values.set(k,structuredClone(v));if(postWrite(k))throw Error("no ack")}
}};
const ref={taskId:"a",stage:{key:"slot:a:b",day:"2026-12-16",from:"11:00",to:"11:30"}};
const x=Date.parse("2026-12-16T23:50:00+08:00"), m=60_000, all=async now=>days([...(await history("2026-12-10")),await readHead()],now);
assert.equal(await readHead(),undefined);
let a=await submit(undefined,ref,x);
await assert.rejects(submit(undefined,ref,x+100),FocusConflict);
await assert.rejects(submit(a,"pause",x-1),ClockChanged);
let paused=await submit(a,"pause",x+5*m);
await assert.rejects(submit(a,"pause",x+6*m),FocusConflict);
assert.equal(view(paused,x+90*m).elapsed,5*m);
let resumed=await submit(await readHead(),"continue",x+15*m);
assert.equal(view(resumed,x+89*m).elapsed,FOCUS);
assert.deepEqual((await all(x+89*m)).slice(-2).map(s=>[s.ms,s.full]),[[5*m,0],[20*m,1]]);
let rest=await submit(resumed,"rest",x+90*m);assert.equal(view(rest,x+92*m).rest,3*m);
assert.equal((await all(x+140*m)).at(-1).ms,20*m);
badWrite=k=>k!==activeKey;
await assert.rejects(submit(rest,ref,x+140*m),/no space/);assert.deepEqual(await readHead(),rest);
badWrite=k=>k===activeKey;
await assert.rejects(submit(rest,ref,x+140*m),/no space/);assert.deepEqual(await readHead(),rest);
assert.equal(values.size,2);
assert.equal((await all(x+140*m)).at(-1).ms,20*m);
badWrite=()=>false;postWrite=()=>true;
const next=await submit(rest,ref,x+140*m);
assert.equal(values.size,2);
await assert.rejects(submit(rest,ref,x+141*m),FocusConflict);
assert.deepEqual(await readHead(),next);
let early=await submit(next,"finish",x+145*m+11_000);
assert.equal((await all(x+165*m)).at(-1).ms,25*m+11000);
assert.equal((await all(x+165*m)).at(-1).full,1);
assert.equal(view(early,x+DAY).elapsed,311000);
await assert.rejects(submit(next,"finish",x+146*m),FocusConflict);
const same=await submit(early,{taskId:"b"},x+166*m);
const future=await all(x+205*m);
assert.equal(future.at(-1).tasks.get("b"),FOCUS);assert.equal(future.at(-1).tasks.get("a"),25*m+11000);
const overlap={...same,id:"s-overlap",runs:[x+170*m]};
assert.equal(days([same,same,overlap],x+215*m).at(-1).ms,29*m);
const exact={...a,runs:[x-15*m]};
assert.deepEqual(days([exact],x+11*m).slice(-2).map(s=>[s.ms,s.full]),[[25*m,0],[0,1]]);
const noPause={...a,runs:[x]};
assert.deepEqual(days([noPause],x+90*m).slice(-2).map(s=>[s.ms,s.full]),[[10*m,0],[15*m,1]]);
const three=[0,1,2].map(i=>({...a,id:"s-r"+i,runs:[x+(10+i*30)*m]}));
assert.deepEqual(days(three,x+160*m).slice(-1).map(s=>[s.ms,s.full,s.tasks.size]),[[75*m,3,1]]);
const broken={...same,closed:false,runs:[x,x-1]};values.set(activeKey,broken);
await assert.rejects(readHead(),/interval/);
await assert.rejects(submit(undefined,ref,x+210*m),/interval/);assert.deepEqual(values.get(activeKey),broken);
console.log("PASS: Beijing midnight 5+20 / 10+15 / exact boundary, 75 min, pause/reload, early end, clipped intervals, rest, conflicting stale writes, unacknowledged commits, partial archive, malformed state, task IDs.");

