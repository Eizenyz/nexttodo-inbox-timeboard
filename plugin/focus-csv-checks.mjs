import assert from "node:assert/strict";
import {registerHooks} from "node:module";
registerHooks({resolve(spec,c,next){return next(spec==="./focus"?"./focus.ts":spec,c)}});
const {activeSpans}=await import("./src/ledger.ts"),{makeCsv,journalRows,filterChoices}=await import("./src/focus-export.ts");
const tr=(zh)=>zh,day="2027-01-14",v=(time)=>Date.parse(day+"T"+time+":00+08:00");
const task="private-id",other="second-id",hidden="old-id";
const round=(id,taskId,start,end,more={})=>({id,taskId,rev:"x",runs:[v(start),v(end)],closed:true,...more});
const rows=[
  round("s-01",task,"09:00","09:25",{source:"manual",limit:0}),
  round("s-02",task,"10:00","10:25"),
  round("s-03",other,"10:15","10:32"),
  round("s-04",hidden,"11:00","11:25"),
  round("s-05","free","12:00","12:12"),
];
const [s]=activeSpans(rows,v("16:00"),day,1).stats;
const titles=new Map([[task,' =SUM(1), "Test"\nsecret'],[other,"\t+1"]]);
const picks=filterChoices([s],titles,tr);
assert.deepEqual(new Set([...picks.keys()]),new Set(["all","free","task:"+task,"task:"+other,"unavailable","conflict"]));
const all=journalRows([s],"all",titles),blank=makeCsv(all,titles,false,tr);
assert.equal(all.reduce((n,x)=>n+x.b-x.a,0),s.ms);
assert.doesNotMatch(blank,/private-id|second-id|old-id|SUM|secret|事项标题/);
const names=makeCsv(all,titles,true,tr);
assert.match(names,/"' =SUM\(1\), ""Test"" secret"/);assert.match(names,/"'\t\+1"/);
assert.doesNotMatch(names,/old-id|private-id|second-id/);
assert.match(names,/事项已移除或不可见/);
assert.match(names,/09:00:00\.000.*09:25:00\.000.*1500.*补记/);
const disputed=journalRows([s],"conflict",titles);assert.equal(disputed.length,1);
const f=journalRows([s],"task:"+task,titles);assert.equal(f.reduce((n,r)=>n+r.b-r.a,0),40*60_000);
assert.equal(disputed[0].b-disputed[0].a,10*60_000);
const csv=makeCsv(f,titles,false,tr);
assert.equal(csv.split("\r\n").filter(Boolean).length,3);
console.log("PASS CSV source projection: manual marker, no IDs/names by default, optional formula-safe UTF-8 labels, no reallocation of contested segments, exact duration union.");
