import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const hooks=registerHooks({resolve(s,c,n){return n(s.startsWith("./")&&c.parentURL?.endsWith(".ts")&&!s.endsWith(".ts")?s+".ts":s,c)}});
const {readCaptureTriage,recordCaptureTriage,readRoundOutcomes,saveRoundOutcome}=await import("./src/focus-triage.ts");
const {captureKey}=await import("./src/focus-notes.ts");
const {bjDay,DAY}=await import("./src/focus.ts");
hooks.deregister();
const base=Date.parse("2026-12-16T00:00:00+08:00"), M=60000, now=base+14*60*M;
const a="0193a000-0000-7000-8000-100000000001",b="0193a000-0000-7000-8000-100000000002",
 id="0193a000-0000-7000-8000-200000000001",folder="0193a000-0000-7000-8000-300000000001";
const timer=(id,taskId,start=base+8*60*M)=>({id:"s-"+id,taskId,rev:"rev-"+id,closed:true,runs:[start,start+25*M]});
const r=timer("sealed",a), ongoing={...timer("now",a),closed:false,runs:[now-10*M]}, free=timer("unlinked","free");
const note={v:1,id,roundId:r.id,taskId:a,began:r.runs[0],at:r.runs[0]+M,text:"核一遍引理 2.3"};
const Other={...note,id:"0193a000-0000-7000-8000-200000000002",roundId:ongoing.id,began:ongoing.runs[0],at:now-M};
const fkey=d=>"focus:"+bjDay(d.runs.at(-1))+":"+d.id;
const rk="focus:resume:v1:"+a+":resume-1",linkK="focus:capture-task:v1:"+id;
const apr="focus:active:v1",tri="focus:triage:v1:",out="focus:outcome:v1:";
const verify=(r,k)=>assert.equal(r.kind,k,JSON.stringify(r));
let db,tasks,mode,writes,failed,serial=0;
const reset=()=>{
 db=new Map([[fkey(r),r],[fkey(free),free],[apr,ongoing],[captureKey(note),note],[captureKey(Other),Other]]);
 tasks=[{id:a,title:"同名",dropped:false},{id:b,title:"同名",dropped:false}];mode="normal";writes=[];failed=new Set();
};
reset();
globalThis.nt={id:()=> "event-"+(++serial),data:async()=>({tasks:structuredClone(tasks),folders:[],shares:[],dependencies:[]}),
 async apply(){throw Error("Native write must never happen")},
 storage:{
  async keys(){return [...db.keys()]},
  async get(k){if(failed.has(k))throw Error("read unavailable");return structuredClone(db.get(k))},
  async set(k,v){
   writes.push(k);
   if(mode==="refuse")throw Object.assign(Error("refused"),{code:"forbidden"});
   db.set(k,structuredClone(v));
   if(mode==="lost")throw Error("ACK lost only");
   if(mode==="unknown")failed.add(k);
   if(mode==="fork"){
     const rival={...v,tip:"peer-"+serial,at:v.at+1};
     db.set(k.slice(0,k.lastIndexOf(":")+1)+rival.tip,rival);
   }
  },
  async remove(){throw Error("History never erased")}
 }};
const T=(n=note,rr=[r,ongoing,free])=>readCaptureTriage([n],rr).then(x=>x.rows.get(n.id));
const O=(rr=[r,ongoing,free])=>readRoundOutcomes(rr).then(x=>x.rows.get(r.id));
const nonReview=()=>[...db].filter(([k])=>!k.startsWith(tri)&&!k.startsWith(out));
assert.equal((await T()).state,"pending");assert.equal((await T(Other)).state,"running");
assert.equal(writes.length,0);
verify(await recordCaptureTriage(Other,{kind:"filed"},undefined,now),"ineligible");
verify(await recordCaptureTriage(note,{kind:"linked",taskId:id},undefined,now),"ineligible");
verify(await recordCaptureTriage(note,{kind:"hint",resumeId:"resume-1"},undefined,now),"ineligible");
assert.equal(writes.length,0);
const handles=await recordCaptureTriage(note,{kind:"filed"},undefined,now);verify(handles,"saved");
assert.deepEqual(await T(),{state:"handled",kind:"filed",tip:handles.tip});
verify(await recordCaptureTriage(note,{kind:"reopen"},undefined,now),"stale");
const reopened=await recordCaptureTriage(note,{kind:"reopen"},handles.tip,now);verify(reopened,"saved");
assert.equal((await T()).state,"pending");assert.equal((await T()).tip,reopened.tip);
db.set(rk,{v:1,id:"resume-1",taskId:a,parent:null,at:now,text:note.text});
const hint=await recordCaptureTriage(note,{kind:"hint",resumeId:"resume-1"},reopened.tip,now);verify(hint,"saved");
assert.equal((await T()).kind,"hint");assert.equal((await T()).hintId,"resume-1");
const savedHint=db.get(rk);db.delete(rk);assert.equal((await T()).state,"unavailable");db.set(rk,savedHint);
db.set(linkK,{v:1,id,roundId:r.id,began:note.began,at:note.at,folderId:folder});
verify(await recordCaptureTriage(note,{kind:"linked",taskId:id},hint.tip,now),"ineligible");
tasks.push({id,dropped:false,title:"核一遍引理"});
const linked=await recordCaptureTriage(note,{kind:"linked",taskId:id},hint.tip,now);verify(linked,"saved");
assert.equal((await T()).kind,"linked");
const keep=nonReview();
const again=await recordCaptureTriage(note,{kind:"reopen"},linked.tip,now);verify(again,"saved");
assert.equal((await T()).state,"pending");assert.equal((await T()).linkedTask,id);
assert.deepEqual(nonReview(),keep);
assert.ok(writes.every(k=>k.startsWith(tri)));
const outcome=await saveRoundOutcome(r,"得到一个反例",undefined,now);verify(outcome,"saved");
assert.equal((await O()).text,"得到一个反例");
const extended={...r,rev:"extended",limit:30*M,runs:[...r.runs,r.runs[1]+3*M,r.runs[1]+8*M]};
db.set(fkey(r),extended);
assert.equal((await O([extended])).text,"得到一个反例");
assert.equal((await T(note,[extended])).state,"pending");
db.set(fkey(r),r);
const correction=await saveRoundOutcome(r,"反例需要非交换",outcome.tip,now);verify(correction,"saved");
verify(await saveRoundOutcome(r,"迟到改动",outcome.tip,now),"stale");
assert.equal((await O()).text,"反例需要非交换");
const clear=await saveRoundOutcome(r,"",correction.tip,now);verify(clear,"saved");
assert.equal((await O()).text,"");assert.equal((await O()).tip,clear.tip);
assert.ok(db.has(out+r.id+":"+outcome.tip));assert.deepEqual(nonReview(),keep);
for(const [round,text] of [[ongoing,"运行中"],[free,"自由无事项"],[r,"x".repeat(161)],[{...r,runs:[...r.runs.slice(0,1),now+M]},"未来"]]){
 verify(await saveRoundOutcome(round,text,undefined,now),"ineligible");
}
tasks=tasks.filter(t=>t.id!==a);
assert.equal((await O()),undefined);
verify(await saveRoundOutcome(r,"已不可见",clear.tip,now),"ineligible");

reset();mode="lost";verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"saved");assert.equal(writes.length,1);
reset();mode="unknown";
const waiting=await recordCaptureTriage(note,{kind:"filed"},undefined,now);verify(waiting,"unconfirmed");
assert.equal((await T()).state,"unavailable");assert.equal(writes.length,1);
failed.clear();assert.equal((await T()).state,"handled");
verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"stale");assert.equal(writes.length,1);
reset();mode="fork";verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"unconfirmed");assert.equal((await T()).state,"unavailable");
reset();mode="refuse";verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"unavailable");assert.equal((await T()).state,"pending");
reset();const conflict={...r,rev:"later",runs:[r.runs[0],r.runs[1]+DAY]};db.set(fkey(conflict),conflict);
assert.equal((await T()).state,"unavailable");verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"ineligible");
verify(await saveRoundOutcome(r,"有歧义的轮",undefined,now),"ineligible");
reset();db.set(captureKey(note),{...note,text:"不同原文"});verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"ineligible");
assert.equal(writes.length,0);
reset();
const replica={...note,roundId:free.id,taskId:"free",began:free.runs[0],at:free.runs[0]+M};
db.set(captureKey(replica),replica);
assert.equal((await readCaptureTriage([note,replica],[r,free])).rows.get(note.id).state,"unavailable");
verify(await recordCaptureTriage(note,{kind:"filed"},undefined,now),"ineligible");
assert.equal(writes.length,0);
console.log("PASS triage/outcomes: closed-only, explicit filed/link/hint/reopen with exact read-back, neither raw text nor native task changed, unresolved visibility, receipt/fork protection, per-round outcome save/replace/clear, hidden/free/active/ambiguous guards.");
