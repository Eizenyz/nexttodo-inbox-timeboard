import {registerHooks} from "node:module";
import assert from "node:assert/strict";
registerHooks({resolve(s,c,n){return n(s.startsWith("./")&&!s.endsWith(".ts")?s+".ts":s,c)}});
const [{Board},{readComparisonPlans},{monthWindow,stepMonth,timedPlan,compare,combine},{activeSpans}]=
 await Promise.all([import("./src/data.ts"),import("./src/plans.ts"),import("./src/focus-calendar.ts"),import("./src/ledger.ts")]);
const z=s=>Date.parse(s+"+08:00"),dec="2026-12-31",jan="2027-01-01";
const item=(id,more={})=>({id,title:id,folder_id:null,start:null,due:null,done_at:null,status:"ready",dropped:false,...more});
const span=(day,from,to)=>({day,from,to});
const b=new Board({tasks:[item("A",{start:jan,start_time:"09:00",due:{date:jan,time:"09:30"}}),item("B"),item("C"),
 item("due",{due:{date:jan,time:"14:00"}}),item("start",{start:jan,start_time:"17:00"}),
 item("long",{start:dec,start_time:"14:00",due:{date:jan,time:"14:00"}}),item("closed",{done_at:1,status:"done"}),item("unknown")],folders:[],user:{id:"anon"},dependencies:[],shares:[]});
const storage=new Map([
 ["plan:A",{day:jan,from:"08:00",to:"08:10",pending:span(jan,"09:00","09:30")}],
 ["slot:A:shadow",span(jan,"09:00","09:30")],
 ["plan:B",span(jan,"09:15","09:45")],
 ["plan:C",span(jan,"08:30","08:50")],
 ["slot:C:late",span(dec,"23:30","24:00")],
 ["plan:due",jan],["plan:start",jan],["plan:closed",span(jan,"08:00","08:10")],
]);
globalThis.nt={storage:{keys:async()=>[...storage.keys()],get:async k=>storage.get(k)}};
const {plans,unavailable}=await readComparisonPlans(b);
assert.equal(unavailable,0);
const rows=[
 {id:"s-cross",taskId:"C",rev:"r1",runs:[z(dec+"T23:50:00"),z(jan+"T00:15:00")],closed:true},
 {id:"s-first",taskId:"A",rev:"r2",runs:[z(jan+"T09:10:00"),z(jan+"T09:35:00")],closed:true},
 {id:"s-contend",taskId:"B",rev:"r3",runs:[z(jan+"T09:20:00"),z(jan+"T09:45:00")],closed:true},
 {id:"s-free",taskId:"free",rev:"r4",runs:[z(jan+"T10:00:00"),z(jan+"T10:12:00")],closed:true}
];
const n=z(jan+"T14:00:00");
const s=activeSpans([...rows,rows[1]],n,jan,2).stats;
const y=s.map(row=>compare(row,timedPlan(b,plans,row.day),true));
const minutes=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v===undefined?v:v/60000]));
assert.deepEqual(y.map(minutes),[
 {ms:10,planned:30,inside:10,outside:0},{ms:62,planned:65,inside:35,outside:27}
]);
assert.deepEqual(minutes(combine(y)),{ms:72,planned:95,inside:45,outside:27});
assert.equal(s[1].conflictMs,15*60_000);
assert.deepEqual(minutes(compare(s[1],timedPlan(b,plans,jan),false)),{ms:62,planned:65});
assert.deepEqual(minutes(compare(s[1],undefined,true)),{ms:62});
assert.deepEqual(monthWindow("2028-02"),{first:"2028-02-01",last:"2028-02-29",count:29,lead:1});
assert.equal(stepMonth("2027-01",-1),"2026-12");
assert.equal(stepMonth("2026-12",1),"2027-01");
storage.set("plan:unknown",{day:jan,from:"not a valid clock",to:"11:00"});
assert.equal((await readComparisonPlans(b)).unavailable,1);
console.log("PASS actual/current plan UTC+8: December 10/30; Jan 1 62/65, within 35 outside 27; clipped year; 15 mins ambiguous included once, native shadows and missing/due/date-only no duration; invalid plan flagged, February leap.");
