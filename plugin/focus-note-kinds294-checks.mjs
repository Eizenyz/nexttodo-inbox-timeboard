
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve:(s,c,n)=>n(s.startsWith("./")&&!/\.[a-z]{2,4}$/.test(s)?s+".ts":s,c)});
const {activeKey}=await import("./src/focus.ts");
const {addIdea,ideasFor,ideasOnDay,decodeCapture,captureKey}=await import("./src/focus-notes.ts");
const {searchCaptures}=await import("./src/focus-note-search.ts");
let seq=0,sideError="",wrongRead=false;
const db=new Map(),trace=[];
globalThis.nt={id:()=>"id-"+(++seq),storage:{
 async get(k){if(wrongRead&&k.startsWith("focus:idea-kind:"))throw Error("tag unavailable");return structuredClone(db.get(k))},
 async keys(){return [...db.keys()]},
 async set(k,v){trace.push(k);
  if(sideError==="refused"&&k.startsWith("focus:idea-kind:"))throw Error("refused");
  db.set(k,structuredClone(v));
  if(sideError==="ack"&&k.startsWith("focus:idea-kind:"))throw Error("lost ACK");
 }
}};
const day="2027-01-15",t=Date.parse(day+"T10:00+08:00");
const head={id:"s-a",rev:"r-1",taskId:"task-a",runs:[t],closed:false,limit:60000};
db.set(activeKey,head);
const before=await addIdea(head,"未分类旧笔记",t+1000);
const later=await addIdea(head,"去取快递",t+2000,"later");
const flagged=await addIdea(head,"完成第一项估计",t+3000,"progress");
assert.equal(before.kind,"saved");
assert.equal(later.kindConfirmed,true);assert.equal(flagged.kindConfirmed,true);
assert.deepEqual(Object.keys(db.get(captureKey(later.row))).sort(),["at","began","id","roundId","taskId","text","v"]);
assert.equal(decodeCapture(captureKey(flagged.row),db.get(captureKey(flagged.row))).text,"完成第一项估计");
assert.deepEqual((await ideasFor(head)).rows.map(r=>r.kind),[undefined,"later","progress"]);
assert.deepEqual((await ideasOnDay(day,[head],()=>true)).rows.map(r=>r.kind),[undefined,"later","progress"]);
const find=()=>searchCaptures({from:day,to:day},[head],()=>true);
assert.deepEqual((await find()).rows.map(r=>r.kind),["progress","later",undefined]);
const key="focus:idea-kind:v1:"+head.id+":"+day+":"+before.row.id;
db.set(key,{v:1,source:captureKey(before.row),kind:"future"});
assert.equal((await find()).rows.at(-1).kind,undefined);assert.equal((await find()).rows.at(-1).text,before.row.text);
db.set(key,{v:1,source:captureKey(later.row),kind:"progress"});
assert.equal((await find()).rows.at(-1).kind,undefined);
sideError="ack";
const confirmedLost=await addIdea(head,"已经写好草稿",t+4000,"progress");
assert.equal(confirmedLost.kindConfirmed,true);
sideError="refused";
const notLabeled=await addIdea(head,"记住看邮件",t+5000,"later");
assert.equal(notLabeled.kind,"saved");assert.equal(notLabeled.kindConfirmed,false);
assert.ok((await find()).rows.some(r=>r.text==="记住看邮件"&&r.kind===undefined));
wrongRead=true;
assert.equal((await find()).rows.length,5);
assert.deepEqual(db.get(activeKey),head);assert.ok(trace.every(k=>k.startsWith("focus:ideas:v1:")||k.startsWith("focus:idea-kind:v1:")));
console.log("PASS 1.29.4 note kinds: byte-compatible original records, legacy/unknown/mismatched tags safe, positive readback after lost ACK, refusal leaves note readable, same round, no task/write side effects.");
