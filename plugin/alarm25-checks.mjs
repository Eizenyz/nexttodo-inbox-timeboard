import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,n){return n(s==="./focus"?s+".ts":s,c)}});
const {makeEndGate}=await import("./src/alarm-ticket.ts");
const {change,MINUTE}=await import("./src/focus.ts");
const base=Date.parse("2027-01-15T16:00:00+08:00");
const due=base+MINUTE;
const r={id:"s-one",rev:"r1",taskId:"private",runs:[base],limit:MINUTE,closed:false};
const done=change(r,"seal",due,"r2");
{
 const owner=makeEndGate(),other=makeEndGate();
 owner.watch(r,due-700,true);other.watch(r,due-700,false);
 const t=owner.beforeSeal(r,due,true);
 assert.ok(t);assert.equal(other.beforeSeal(r,due,false),undefined);
 assert.equal(owner.verified(t,done,due+10,true),true);
 assert.equal(owner.verified(t,done,due+100,true),false);
 assert.equal(other.verified(undefined,done,due+100,false),false);
}
{
 const reloaded=makeEndGate();
 assert.equal(reloaded.watch(done,due+300,true),undefined);
 assert.equal(reloaded.beforeSeal(r,due+300,true),undefined);
}
for(const late of [4200,60_000,600_000]){
 const g=makeEndGate();g.watch(r,due-500,true);
 assert.equal(g.beforeSeal(r,due+late,true),undefined);
}
{
 const g=makeEndGate();g.watch(r,due-600,true);const t=g.beforeSeal(r,due,true);assert.ok(t);
 assert.equal(g.verified(t,done,due+4500,true),false);
}
{
 const g=makeEndGate();g.watch(r,due-600,true);g.discard();
 assert.equal(g.beforeSeal(r,due,true),undefined);
}
{
 const g=makeEndGate();g.watch(r,due-700,true);
 const ended=change(r,"finish",due-500,"r2");
 assert.equal(g.watch(ended,due-500,true),undefined);
 assert.equal(g.beforeSeal(r,due,true),undefined);
}
{
 const g=makeEndGate(),rest=change(done,"rest",due,"r3"),end=rest.restUntil;
 g.watch(rest,end-900,true);assert.equal(g.watch(rest,end+20,true)?.kind,"break");
 assert.equal(g.watch(rest,end+40,true),undefined);
 assert.equal(g.beforeSeal(rest,end+40,true),undefined);
}
for(let i=1;i<=200;i++){
 const pauseAt=base+4000+i*16, resumedAt=pauseAt+23_000+i*4;
 const paused=change(r,"pause",pauseAt,"p"),resumed=change(paused,"continue",resumedAt,"q");
 const deadline=resumedAt+MINUTE-(pauseAt-base),g=makeEndGate();
 g.watch(r,pauseAt-700,true);g.watch(paused,pauseAt,true);g.watch(resumed,deadline-750,true);
 assert.equal(g.beforeSeal(r,deadline,true),undefined);
 g.watch(resumed,deadline-40,true);
 const t=g.beforeSeal(resumed,deadline,true);
 assert.equal(g.verified(t,change(resumed,"seal",deadline,"s"),deadline,true),true);
}
console.log("PASS deadline evidence against real focus.ts: 200 deterministic pause/resume histories; exclusive focused surface, reload/hidden/late suppressed, manual end no replay, distinct break, only one exact durable expiry.");
