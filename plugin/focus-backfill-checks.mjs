import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const hook=registerHooks({resolve(spec,context,next){
  return next(((spec==="./focus"||spec==="./focus-exclusion"||spec==="./focus-correction"||spec==="./focus-extra")||spec==="./ledger")&&context.parentURL?.endsWith(".ts")?spec+".ts":spec,context);
}});
const {readManual,saveManual,removeManual,undoManual}=await import("./src/focus-backfill.ts");
const {activeSpans}=await import("./src/ledger.ts");
hook.deregister();
const d="2026-12-15", now=Date.parse(d+"T20:00:00+08:00"), M=60_000;
const bj=(day,time)=>Date.parse(day+"T"+time+":00+08:00");
const D=(from,to,taskId="A",day=d)=>({day,from,to,taskId});
const good={
 id:"s-original",rev:"old",taskId:"original",closed:true,
 runs:[bj(d,"09:00"),bj(d,"09:25")]
};
const active={
 id:"s-active",rev:"a",taskId:"pending",closed:false,limit:0,
 runs:[bj(d,"19:28")]
};
const ak="focus:active:v1",oldKey="focus:"+d+":"+good.id,
  prefix="focus:manual:v1:", snapBefore=new Map([[oldKey,good],[ak,active]]);
let values=new Map(),writes=[],i=0,writeMode="normal",unreadable="",collision;
const reset=()=>{values=new Map(structuredClone([...snapBefore]));writes=[];writeMode="normal";unreadable="";collision=undefined};
reset();
const exact=(response,kind)=>assert.equal(response.kind,kind,JSON.stringify(response));
const key=(id,tip)=>prefix+id+":"+tip;
globalThis.nt={id:()=> "anon-"+(++i),storage:{
 async get(k){if(k===unreadable)throw Error("not read");return structuredClone(values.get(k))},
 async keys(){return [...values.keys()]},
 async set(k,v){
  writes.push(k);
  if(writeMode==="denied")throw Object.assign(Error("denied"),{code:"forbidden"});
  values.set(k,structuredClone(v));
  if(writeMode==="late-peer"){
    const z={...v,id:"m-peer",tip:"peer-op",draft:collision};
    values.set(key(z.id,z.tip),z);
  }
  if(writeMode==="noack")throw Error("commit but transport acknowledgement lost");
  if(writeMode==="unknown")unreadable=k;
 },
 async remove(){throw Error("never deletes history")}
},async apply(){throw Error("never touches native tasks")}};
const conserve=()=>{assert.deepEqual(values.get(oldKey),good);assert.deepEqual(values.get(ak),active);assert.ok(writes.every(k=>k.startsWith(prefix)))};
assert.deepEqual(await readManual(),{records:[],rounds:[],unavailable:0,conflicts:0});
assert.equal(writes.length,0);
exact(await saveManual(D("20:00","20:01"),undefined,now),"invalid");
exact(await saveManual(D("23:50","00:05"),undefined,now),"invalid");
exact(await saveManual(D("09:00","10:00","A","2026-02-30"),undefined,now),"invalid");
exact(await saveManual(D("08:55","09:05"),undefined,now),"overlap");
exact(await saveManual(D("19:45","20:00"),undefined,now),"overlap");
assert.equal(writes.length,0);
const create=await saveManual(D("08:30","09:00"),undefined,now);exact(create,"saved");
const addB=await saveManual(D("08:55","09:24","B"),undefined,now);exact(addB,"overlap");assert.equal(addB.overlapMs,29*M);
const a=await readManual(), existing=a.records[0];
assert.equal(a.rounds[0].source,"manual");assert.equal(a.rounds[0].limit,0);
assert.equal(a.rounds[0].id,existing.id);assert.equal(a.rounds[0].taskId,"A");
assert.deepEqual(activeSpans([good,...a.rounds],now,d,1).stats.map(r=>[r.ms,r.full]),[[55*M,1]]);
exact(await saveManual(D("08:00","08:30"),{...existing,tip:"thread-stale"},now),"stale");
const edit=await saveManual(D("08:00","08:30","B"),existing,now);exact(edit,"saved");
let current=(await readManual()).records[0];
assert.equal(current.draft.taskId,"B");assert.equal(current.kind,"edit");assert.equal(current.tip,edit.tip);
exact(await removeManual(existing.id,existing.tip,now),"stale");
const withdrawal=await removeManual(current.id,current.tip,now);exact(withdrawal,"saved");
current=(await readManual()).records[0];
assert.equal(current.day,d);assert.deepEqual(current.lastDraft,D("08:00","08:30","B"));assert.equal(current.draft,null);
assert.equal((await readManual()).rounds.length,0);assert.equal(values.has(key(create.id,create.tip)),true);
const occupy=await saveManual(D("08:10","08:20","Other"),undefined,now);exact(occupy,"saved");
exact(await undoManual(current.id,current.tip,now),"overlap");
exact(await removeManual(occupy.id,occupy.tip,now),"saved");
const restored=await undoManual(current.id,current.tip,now);exact(restored,"saved");
exact(await undoManual(restored.id,restored.tip,now),"stale");
assert.equal((await readManual()).rounds.length,1);
assert.equal((await readManual()).records.find(r=>r.id===restored.id).canUndo,false);
const oldArchive=JSON.stringify(values.get(oldKey));conserve();

reset();
const empty=await saveManual(D("23:30","24:00","","2026-12-14"),undefined,now);exact(empty,"saved");
assert.equal((await readManual()).rounds[0].taskId,"free");
exact(await undoManual(empty.id,empty.tip,now),"saved");assert.equal((await readManual()).rounds.length,0);
const base=await saveManual(D("07:00","07:30"),undefined,now);exact(base,"saved");
const fix=await saveManual(D("07:30","08:00"),base,now);exact(fix,"saved");
const ce=await undoManual(fix.id,fix.tip,now);exact(ce,"saved");
assert.equal((await readManual()).records.find(r=>r.id===base.id).draft.from,"07:00");
conserve();

reset();
const forkBase=await saveManual(D("06:00","06:30"),undefined,now);exact(forkBase,"saved");
const forkOne=await saveManual(D("06:30","07:00"),forkBase,now);exact(forkOne,"saved");
const clone={...values.get(key(forkOne.id,forkOne.tip)),tip:"incoming-rival",draft:D("06:45","07:15","B")};
values.set(key(clone.id,clone.tip),clone);
const fork=await readManual();assert.equal(fork.conflicts,1);assert.equal(fork.rounds.length,0);
exact(await saveManual(D("10:00","10:20"),undefined,now),"unavailable");
exact(await removeManual(forkOne.id,forkOne.tip,now),"stale");
assert.equal(values.has(key(forkOne.id,forkOne.tip)),true);
assert.equal(values.has(key(clone.id,clone.tip)),true);
conserve();

reset();unreadable=oldKey;
exact(await saveManual(D("10:00","10:30"),undefined,now),"unavailable");
assert.equal(writes.length,0);
unreadable=ak;
exact(await saveManual(D("10:00","10:30"),undefined,now),"unavailable");
assert.equal(writes.length,0);
reset();writeMode="noack";
exact(await saveManual(D("10:00","10:30"),undefined,now),"saved");
assert.equal(writes.length,1);
reset();writeMode="denied";
exact(await saveManual(D("10:00","10:30"),undefined,now),"unavailable");
assert.equal((await readManual()).rounds.length,0);
reset();writeMode="unknown";
const possible=await saveManual(D("10:00","10:30"),undefined,now);exact(possible,"unconfirmed");
assert.equal(writes.length,1);assert.equal((await readManual()).unavailable,1);
unreadable="";assert.equal((await readManual()).records[0].id,possible.id);
const before=writes.length;
exact(await saveManual(D("10:00","10:30"),undefined,now),"overlap");
assert.equal(writes.length,before);conserve();

reset();writeMode="late-peer";collision=D("11:15","11:35","peer");
const pair=await saveManual(D("11:00","11:30"),undefined,now);exact(pair,"saved");
assert.equal(pair.overlapMs,15*M);
const union=activeSpans((await readManual()).rounds,now,d,1).stats[0];
assert.equal(union.ms,35*M);assert.equal(union.conflictMs,15*M);assert.equal(union.full,0);
assert.equal(JSON.stringify(values.get(oldKey)), oldArchive);conserve();
console.log("PASS: actual manual engine, Beijing date/time bounds, fixed archive/active + half-open overlap, add/edit/withdraw/undo w audit, stale/forks fail closed, no acknowledged-write duplication, late concurrent union, timer and native facts untouched.");
