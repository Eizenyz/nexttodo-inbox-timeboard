
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve:(p,c,next)=>next(p.startsWith("./")&&!/\.[a-z]{2,4}$/.test(p)?p+".ts":p,c)});
const {axisWindow,inAxis,groupedRounds297}=await import("./src/journal-297.ts");
const {switchFocus297}=await import("./src/focus-switch297.ts");
const {activeSpans}=await import("./src/ledger.ts");
const {submit,readHead,activeKey,bjDay}=await import("./src/focus.ts");
const base=Date.parse("2027-01-15T00:00:00+08:00"),m=(x)=>base+x*60000;
const day=bjDay(base),at=m(14*60+5);
const r={id:"s-r",rev:"r-1",taskId:"free",folderId:"lab",closed:true,limit:0,runs:[m(14*60),m(14*60+1),m(14*60+3),m(14*60+4)]};
const spans=(rr,t=at)=>activeSpans(rr,t,day,1).stats[0];
const stat=spans([r]);
const g=groupedRounds297(stat.spans,[r],base,at);
assert.equal(g.length,1);assert.deepEqual(g[0].parts,stat.spans);
assert.deepEqual(g[0].group,{id:r.id,focus:120000,pause:120000,running:false,paused:false});
const paused={...r,closed:false};
const p=groupedRounds297(spans([paused]).spans,[paused],base,at);
assert.equal(p[0].group.pause,180000);assert.equal(p[0].group.paused,true);
assert.ok(groupedRounds297(spans([paused],m(1500)).spans,[paused],base,m(1500)).every(x=>!x.group));
assert.equal(groupedRounds297(stat.spans.slice(1),[r],base,at)[0].group,undefined);
const manual={...r,source:"manual"};
assert.equal(groupedRounds297(spans([manual]).spans,[manual],base,at).length,2);
const cross={...r,runs:[m(-5),m(5),m(10),m(20)]};
assert.ok(groupedRounds297(spans([cross]).spans,[cross],base,at).every(x=>!x.group));
const competing={...r,id:"s-other",taskId:"other",folderId:undefined,runs:[m(14*60+0.5),m(14*60+1.5)]};
assert.ok(groupedRounds297(spans([r,competing]).spans,[r,competing],base,at).every(x=>!x.group));
assert.equal(inAxis({a:m(720),b:m(724)},axisWindow(base,"morning")),undefined);
assert.deepEqual(inAxis({a:m(719),b:m(724)},axisWindow(base,"afternoon")),{a:m(720),b:m(724)});
assert.deepEqual(axisWindow(base,"evening"),{start:m(1080),end:m(1440)});
// Independently inject rejection, stale revisions, lost read-back, changed destination and double taps.
const old={id:"s-old",rev:"old",taskId:"free",folderId:"lab",runs:[m(8*60)],limit:0,closed:false};
const target={taskId:"task-B",limit:60000};
const close={...old,rev:"closed",closed:true,runs:[old.runs[0],m(8*60+2)]};
const current={id:"s-new",rev:"open",taskId:target.taskId,runs:[m(8*60+3)],limit:60000,closed:false};
const now=()=>m(8*60+2);
let writes=[],seen;
for(const writeError of ["refused","lost_ack","wrong_return"]){
 const d={read:async()=>old,write:async(e,a)=>{writes.push(a);if(writeError!=="wrong_return")throw Error(writeError);return old}};
 writes=[];assert.equal((await switchFocus297(old,target,now,async()=>true,undefined,d)).kind,"old-unconfirmed");assert.deepEqual(writes,["finish"]);
}
writes=[];
let n=0;
const d={read:async()=>old,write:async(e,a)=>{writes.push([e,a]);return a==="finish"?close:current}};
assert.equal((await switchFocus297({...old,rev:"stale"},target,now,async()=>true,undefined,d)).kind,"unchanged");assert.equal(writes.length,0);
const stayed=await switchFocus297(old,target,now,async()=>++n===1,s=>seen=s,d);
assert.deepEqual(stayed,{kind:"old-kept",round:close});assert.deepEqual(writes,[[old,"finish"]]);assert.equal(seen.folderId,"lab");
writes=[];
const failStart={...d,write:async(e,a)=>{writes.push(a);if(a==="finish")return close;throw Error("unknown after starting")}};
assert.deepEqual(await switchFocus297(old,target,now,async()=>true,undefined,failStart),{kind:"new-unconfirmed",round:close});
assert.deepEqual(writes,["finish",target]);
let release;const gate=new Promise(r=>{release=r});
writes=[];
const a=switchFocus297(old,target,now,async()=>{await gate;return true},undefined,d);
const b=await switchFocus297(old,target,now,async()=>true,undefined,d);assert.equal(b.kind,"unchanged");
release();assert.equal((await a).kind,"started");
assert.deepEqual(writes,[[old,"finish"],[close,target]]);
// Exercise the real persistence path: a closed folder-only round is archived
// under its original identity and the new task has a different active head.
const store=new Map();let id=0;
globalThis.nt={id:()=>"x"+(++id),storage:{get:async k=>structuredClone(store.get(k)),keys:async()=>[...store.keys()],
 set:async(k,v)=>{store.set(k,structuredClone(v))}}};
const live=await submit(undefined,{taskId:"free",folderId:"lab",limit:0},m(480));
const switched=await switchFocus297(live,target,now,async()=>true);
assert.equal(switched.kind,"started");assert.equal((await readHead()).taskId,target.taskId);
assert.equal(store.get(activeKey).folderId,undefined);
const original=store.get("focus:"+day+":"+live.id);
assert.deepEqual(original.runs,[m(480),m(482)]);assert.equal(original.folderId,"lab");assert.equal(original.taskId,undefined);
console.log("PASS 1.29.7 exact zoom endpoints, honest grouping incl. pause and cross-day fallback, refusal/unknown/revision/double tap switch safety, real folder-to-task durability.");
