import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(s,c,n){
 return n(s.startsWith("./")&&!s.endsWith(".ts")&&c.parentURL?.endsWith(".ts")?s+".ts":s,c);
}});
const {activeSpans}=await import("./src/ledger.ts");
const {readCorrections,projectCorrections,writeCorrection}=await import("./src/focus-correction.ts");
const {currentBlocks,addFollowup,defaultSlot,rereadBlocks}=await import("./src/focus-next-block.ts");
const {savedPlan}=await import("./src/plan-snapshot.ts");
const {Board}=await import("./src/data.ts");
const {aggregate}=await import("./src/studio-data.ts");

const d="2027-01-15",nextDay="2027-01-16",at=(t,day=d)=>Date.parse(day+"T"+t+"+08:00");
const t=(id,rest={})=>({id,title:id,done_at:null,dropped:false,status:"ready",folder_id:null,...rest});
const raw={user:{id:"user"},folders:[],tasks:[t("a"),t("b")],dependencies:[],shares:[]};
const running={id:"s-running",taskId:"a",rev:"active",closed:false,limit:0,runs:[at("16:00")]};
const original={id:"s-test",taskId:"a",rev:"archive",closed:true,limit:25*60_000,runs:[at("23:40"),at("23:50"),at("00:15",nextDay),at("00:30",nextDay)]};
const k="focus:"+nextDay+":"+original.id, head="focus:active:v1";
const val=new Map([[k,structuredClone(original)]]), log=[];
let i=0, failure="";
globalThis.nt={id:()=>"key-"+ ++i,data:async()=>structuredClone(raw),storage:{
 keys:async()=>[...val.keys()],get:async k=>structuredClone(val.get(k)),
 async set(k,v){log.push(k);if(failure==="no-space")throw Error("full");
   val.set(k,structuredClone(v));if(failure==="no-ack")throw Error("request timeout")},
 remove(){throw Error("must not delete")}
}, apply(){throw Error("must not edit native tasks")}};
const daytotals=async()=>{
 const r=projectCorrections([original],await readCorrections([original]));
 const agg=aggregate(r,at("17:00",nextDay),2027).counts.get("a");
 const details=activeSpans(r,at("17:00",nextDay),nextDay,2).stats;
 return [details.map(x=>[x.ms/60_000,x.full]),agg.ms/60_000,agg.rounds];
};
assert.deepEqual(await daytotals(),[[[10,0],[15,1]],25,1]);
assert.equal(await writeCorrection(original,at("23:40")), "ineligible");
assert.equal(await writeCorrection(running,at("16:01")), "ineligible");
failure="no-ack";
assert.equal(await writeCorrection(original,at("00:20",nextDay)),"saved");
failure="";
let book=await readCorrections([original]);let tip=book.rows.get(original.id).tip;
assert.deepEqual(await daytotals(),[[[10,0],[5,0]],15,0]);
assert.deepEqual(val.get(k),original);assert.equal(log.length,1);
assert.equal(await writeCorrection(original,null),"stale");
assert.equal(await writeCorrection(original,at("00:00",nextDay),tip),"saved");
assert.deepEqual(await daytotals(),[[[10,0],[0,0]],10,0]);
book=await readCorrections([original]);tip=book.rows.get(original.id).tip;
assert.equal(await writeCorrection(original,null,tip),"saved");
assert.deepEqual(await daytotals(),[[[10,0],[15,1]],25,1]);
assert.deepEqual(val.get(k),original);
const edges=[...val.entries()].filter(([k])=>k.startsWith("focus:correct-end:v1:"));
const rival={...edges[0][1],tip:"peer",end:at("00:17",nextDay)};
val.set("focus:correct-end:v1:"+original.id+":"+rival.tip,rival);
const fork=await readCorrections([original]);assert.equal(fork.partial,1);
assert.deepEqual(projectCorrections([original],fork),[original]);
val.delete("focus:correct-end:v1:"+original.id+":"+rival.tip);
failure="no-space";const ambiguous=await writeCorrection(original,at("00:18",nextDay),edges[2][1].tip);
assert.equal(ambiguous,"unconfirmed");failure="";
assert.deepEqual(await daytotals(),[[[10,0],[15,1]],25,1]);
const base={day:d,from:"15:55",to:"16:30"}, other={day:d,from:"16:10",to:"16:35"};
val.set("plan:a",base);val.set("plan:b",other);
assert.deepEqual((await rereadBlocks(at("16:00"))).map(x=>x.target.stage.key),["plan:a"]);
assert.deepEqual((await rereadBlocks(at("16:15"))).map(x=>x.target.stage.key),["plan:a","plan:b"]);
assert.deepEqual((await rereadBlocks(at("16:30"))).map(x=>x.target.stage.key),["plan:b"]);
assert.equal(currentBlocks(new Board({...raw,tasks:[t("a",{done_at:123})]}),new Map([["a",[{key:"plan:a",value:base}]]]),at("16:00")).length,0);
const dated={day:nextDay,from:"12:00",to:"12:30"};const now=at("11:00",nextDay);
assert.equal(await addFollowup(original,dated,now),"saved");
assert.equal(await addFollowup(original,dated,now),"stale");
assert.equal(await addFollowup(original,{day:nextDay,from:"11:50",to:"12:01"},now),"stale");
assert.equal(await addFollowup(original,{...dated,from:"10:00"},now),"ineligible");
assert.deepEqual(val.get("plan:a"),base);
assert.deepEqual(val.get(k),original);
assert.equal([...val.entries()].filter(([k])=>k.startsWith("slot:a:")).length,1);
raw.tasks[0].done_at=123;assert.equal(await addFollowup(original,{...dated,from:"12:05"},now),"stale");
assert.deepEqual(defaultSlot(at("23:29")), {day:nextDay,from:"09:00",to:"09:30"});
val.set("flow24:plan:"+d,[{taskId:"a",a:at("09:10"),b:at("09:50")}]);assert.deepEqual(await savedPlan(d),[{taskId:"a",a:at("09:10"),b:at("09:50")}]);
assert.equal(await savedPlan(nextDay),undefined);
val.set("flow24:plan:"+nextDay,[{taskId:"a",a:at("09:10"),b:at("09:50")}]);await assert.rejects(savedPlan(nextDay));
assert.equal(val.get(head),undefined);
console.log("PASS: v1.28 real modules; chosen segment, overlap options & half-open bounds, subtle cross-midnight/pause/cycle counts, audit/undo, conflict & lost acknowledgement, same-task future slot and snapshot provenance.");

