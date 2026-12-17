import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(spec,ctx,next){return next(/^\.\/[\w-]+$/.test(spec)?spec+".ts":spec,ctx)}});
const {activeKey,bjDay}=await import("./src/focus.ts");
const A=await import("./src/focus-capture-task.ts");
const B=await import("./src/focus-capture-task.ts?frame=2");
const uuid=n=>"018ff112-abcd-7000-8000-"+String(n).padStart(12,"0");
const inbox=uuid(1), other=uuid(2), sourceTask=uuid(3), parent=uuid(4), id=uuid(5);
const began=Date.parse("2026-12-15T23:50:00+08:00");
const round={id:"s-"+uuid(6),rev:uuid(7),taskId:sourceTask,began,runs:[began,began+15*60_000],closed:true};
delete round.began;
const idea={v:1,id,roundId:round.id,taskId:sourceTask,began,at:began+11*60_000,text:"买东西"};
const noteKey="focus:ideas:v1:"+idea.roundId+":"+bjDay(idea.at)+":"+id;
const receiptKey="focus:capture-task:v1:"+id;
const folder=(id,name,parent_id=null)=>({id,name,parent_id});
let data,store,trace,ack,receiptFault,afterReceipt,unavailable,callsToCreate;
const reset=()=>{
  data={user:{id:"synthetic"},tasks:[],dependencies:[],shares:[],folders:[folder(inbox,"📥 00 收集箱"),folder(other,"其他")]};
  store=new Map([[activeKey,structuredClone(round)],[noteKey,structuredClone(idea)]]);
  trace=[];ack=undefined;receiptFault=undefined;afterReceipt=null;unavailable=null;callsToCreate=0;
};
globalThis.nt={context:{language:"zh"},data:async()=>structuredClone(data),id(){throw Error("must not mint an ID at promotion time")},
 storage:{async keys(){return [...store.keys()]},
 async get(k){if(k===unavailable)throw Error("storage unavailable");return structuredClone(store.get(k))},
 async set(k,v){trace.push(k);if(receiptFault==="lost-before")throw Error("no acknowledgement");
   store.set(k,structuredClone(v));
   afterReceipt?.();
   if(receiptFault==="lost-after")throw Error("no acknowledgement");
 }
 },
 async apply(ops){
   callsToCreate++;trace.push(...ops);
   if(ack==="before")throw Error("unknown commit");
   for(const o of ops){
     assert.deepEqual(Object.keys(o).sort(),["folder_id","id","op","title"]);
     assert.equal(o.op,"task.create");
     if(data.tasks.some(t=>t.id===o.id))throw Object.assign(Error("conflict"),{code:"conflict"});
     data.tasks.push({id:o.id,title:o.title,folder_id:o.folder_id,start:null,due:null,done_at:null});
   }
   if(ack==="after")throw Error("unknown commit");
 }
};
const unchanged=()=>{assert.deepEqual(store.get(noteKey),idea);assert.deepEqual(store.get(activeKey),round)};
reset();
assert.deepEqual(await A.inspectCaptureTask(idea),{kind:"ready",folderId:inbox,folderName:"📥 00 收集箱",title:"买东西"});
assert.equal(trace.length,0);
assert.deepEqual(await A.promoteCaptureTask(idea,inbox),{kind:"present",taskId:id});
assert.equal(data.tasks.length,1);
assert.equal(callsToCreate,1);
assert.equal(trace[0],receiptKey);
unchanged();
data.tasks[0].title="买文具";data.tasks[0].folder_id=other;data.tasks[0].done_at=1;
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"present");
assert.equal(callsToCreate,1);
assert.equal(data.tasks[0].title,"买文具");
data.tasks.length=0;
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");
assert.equal(callsToCreate,1,"never recreate a vanished known ID");
unchanged();
reset();data.tasks.push({id,folder_id:inbox,title:"collision"});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"invalid");assert.equal(trace.length,0);
reset();ack="after";
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"present");
assert.equal(callsToCreate,1);unchanged();
reset();ack="before";
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");
assert.equal(callsToCreate,1);unchanged();
for(const fault of ["lost-before","lost-after"]){
  reset();receiptFault=fault;
  assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");
  assert.equal(callsToCreate,0);unchanged();
}
reset();
const duo=await Promise.all([A.promoteCaptureTask(idea,inbox),B.promoteCaptureTask(idea,inbox)]);
assert.ok(duo.every(s=>s.kind==="present"||s.kind==="pending"));
assert.equal(data.tasks.length,1,"different frames cannot duplicate the native task");
unchanged();
reset();
const local=await Promise.all([A.promoteCaptureTask(idea,inbox),A.promoteCaptureTask(idea,inbox)]);
assert.ok(local.every(s=>s.kind==="present"||s.kind==="pending"));assert.equal(callsToCreate,1);
reset();store.set(activeKey,{...round,closed:false});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"active");assert.equal(trace.length,0);
reset();store.set(activeKey,{...round,closed:false,runs:[began]});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"active");assert.equal(trace.length,0);
reset();store.delete(activeKey);store.set("focus:"+bjDay(began+15*60_000)+":"+round.id,round);
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"present");
reset();store.set("focus:"+bjDay(began+15*60_000)+":"+round.id,{...round,runs:[began,began+13*60_000]});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"invalid");assert.equal(trace.length,0);
reset();store.set("focus:ideas:v1:s-other:"+bjDay(idea.at)+":"+id,idea);
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"stale");assert.equal(trace.length,0);
reset();store.set(noteKey,{...idea,text:"不是原想法"});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"stale");assert.equal(trace.length,0);
reset();assert.equal((await A.promoteCaptureTask({...idea,text:"长".repeat(201)},inbox)).kind,"invalid");assert.equal(trace.length,0);
reset();unavailable=noteKey;
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"unavailable");assert.equal(trace.length,0);
reset();assert.equal((await A.promoteCaptureTask(idea,other)).kind,"stale");assert.equal(trace.length,0);
reset();data.folders.push(folder(parent,"Inbox"));
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"noInbox");assert.equal(trace.length,0);
reset();data.folders[0].parent_id=parent;
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"noInbox");assert.equal(trace.length,0);
reset();data.folders[0].plugin={access:"edit"};
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"noInbox");assert.equal(trace.length,0);
reset();data.folders[0].parent_id=parent;data.folders.push(folder(parent,"共享套箱"));data.shares.push({folder_id:parent,members:["mock"],viewers:[]});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"noInbox");assert.equal(trace.length,0);
reset();afterReceipt=()=>data.shares.push({folder_id:inbox,members:["mock"],viewers:[]});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");assert.equal(callsToCreate,0);
reset();afterReceipt=()=>store.set(activeKey,{...round,closed:false,runs:[began]});
assert.equal((await A.promoteCaptureTask(idea,inbox)).kind,"pending");assert.equal(callsToCreate,0);
console.log("PASS capture promotion: 23 synthetic cases, one canonical task with no dates, checked native folder, live/paused/archived authority, lost ACK, two frames, missing/deleted task, unchanged captures");
