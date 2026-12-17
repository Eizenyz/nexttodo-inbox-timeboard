import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const hooks=registerHooks({resolve(s,c,n){return n(["./focus","./focus-notes"].includes(s)&&c.parentURL?.endsWith(".ts")?s+".ts":s,c)}});
const {searchCaptures,recentTaskCaptures,promoteCapture}=await import("./src/focus-note-search.ts");
const {getResume,captureKey}=await import("./src/focus-notes.ts");
const {bjDay,DAY}=await import("./src/focus.ts");
hooks.deregister();
const base=Date.parse("2026-12-16T00:00:00+08:00"), d="2026-12-16", now=base+13*60*60000;
const from="2026-12-01",to="2026-12-31", readVisible=id=>["a","b","c"].includes(id);
const round=(id,taskId,start=base+8*60*60000)=>({id:"s-"+id,taskId,rev:"rev-"+id,limit:0,closed:true,runs:[start,start+25*60000]});
const archive=r=>"focus:"+bjDay(r.runs.at(-1))+":"+r.id;
const a=round("a","a"),b=round("b","b"),free=round("free","free"),hidden=round("hidden","secret"),unknown=round("unknown","a"),
  ambiguous=round("ambiguous","c"), outsider=round("outsider","gone",base-DAY*41+8*60*60000);
const session=(id,r,text,at=r.runs[0]+120000)=>({v:1,id,roundId:r.id,taskId:r.taskId,began:r.runs[0],at,text});
const a1=session("n-01",a,"矩阵　引理 ２．３　Schrödinger"),a2=session("n-02",a,"从下一段继续",a.runs[0]+240000),
 bx=session("n-03",b,"矩阵 引理 2.3",b.runs[0]+180000),fx=session("f-04",free,"自由专注：矩阵"),hiddenN=session("f-05",hidden,"不可见具体标题和矩阵"),
 corrupt=session("f-06",a,"本条损坏"),ghost=session("f-07",unknown,"无归属矩阵"),ax=session("f-08",ambiguous,"歧义矩阵"),prior=session("f-09",outsider,"过去灵感");
const series=[a,b,free,hidden,ambiguous,{...ambiguous,runs:[ambiguous.runs[0],ambiguous.runs[1]+1000]},outsider];
let db,reads,writes,seq=0,mode,meta;
const snapshot=()=>[...db].filter(([k])=>!k.startsWith("focus:resume:v1:"));
const reset=()=>{
 db=new Map([[archive(a),a],[archive(b),b],[archive(free),free],[archive(hidden),hidden],[archive(outsider),outsider],[archive(ambiguous),ambiguous]]);
 for(const row of [a1,a2,bx,fx,hiddenN,ghost,ax,prior])db.set(captureKey(row),row);
 db.set(captureKey(corrupt),{...corrupt,text:"original value\ninvalid"});
 reads=[];writes=[];mode="normal";
 meta=async()=>({tasks:[{id:"a",title:"标题重复",dropped:false},{id:"b",title:"标题重复",dropped:false},{id:"c",title:"另一任务",dropped:false}]});
};
reset();
globalThis.nt={id:()=> "anon-"+ ++seq,data:()=>meta(),storage:{
 async keys(){return [...db.keys()]},
 async get(k){reads.push(k);if(mode==="unconfirmed"&&k.startsWith("focus:resume:v1:")&&db.has(k))throw Error("disconnected");return structuredClone(db.get(k))},
 async set(k,v){
  writes.push(k);
  if(mode==="refused")throw Error("refused");
  db.set(k,structuredClone(v));
  if(mode==="acklost")throw Error("saved but lost ACK");
  if(mode==="fork"&&k.startsWith("focus:resume:v1:")){
    const rival={...v,id:"rival-"+seq,text:"同时的另一处提示"};
    db.set("focus:resume:v1:"+v.taskId+":"+rival.id,rival);
  }
 },
 async remove(){throw Error("do not delete records")}
},async apply(){throw Error("never mutate native task")}};
const kind=(r,status)=>assert.equal(r.kind,status,JSON.stringify(r));
const same=(before)=>assert.deepEqual(snapshot(),before);
const allowedWrites=()=>assert.ok(writes.every(k=>k.startsWith("focus:resume:v1:")));
const scope=(more={})=>({from,to,...more});
const search=(more={})=>searchCaptures(scope(more),series,readVisible);
const match=await search({query:"矩阵　引理　2.3　SCHRÖDINGER"});
kind(match,"ok");assert.deepEqual(match.rows.map(n=>n.id),[a1.id]);assert.equal(match.unavailable,1);
assert.equal(reads.includes(captureKey(hiddenN)),false);
assert.equal(reads.includes(captureKey(ghost)),false);
assert.equal(reads.includes(captureKey(ax)),false);
assert.equal(reads.includes(captureKey(prior)),false);
assert.equal(writes.length,0);
let rows=(await recentTaskCaptures("a",from,to,series,readVisible)).rows;
assert.deepEqual(rows.map(r=>r.id),[a2.id,a1.id]);assert.ok(rows.every(r=>r.taskId==="a"));
rows=(await search({taskId:"free",query:"矩阵"})).rows;assert.deepEqual(rows.map(r=>r.id),[fx.id]);
assert.equal((await search({taskId:"secret"})).rows.length,0);
assert.equal((await search({taskId:"a",query:"标题重复"})).rows.length,0);
kind(await search({from:"2026-02-30"}),"invalid");kind(await search({from:"2026-11-01"}),"invalid");
kind(await search({query:"x".repeat(121)}),"invalid");kind(await search({limit:61}),"invalid");
for(let i=0;i<245;i++){
 const row=session("z-"+String(i).padStart(3,"0"),a,"人工样本 "+i,a.runs[0]+ i*2000);
 db.set(captureKey(row),row);
}
reads=[];
const many=await search({query:"人工样本",taskId:"a",limit:60});
kind(many,"ok");assert.equal(many.rows.length,60);assert.equal(many.examined,240);assert.equal(many.matched,240);
assert.equal(many.more,true);assert.equal(many.truncated,true);
assert.equal(reads.length,240);assert.ok(many.rows[0].at>=many.rows.at(-1).at);
const unknownRange=await search({query:"不存在的字串",taskId:"a"});
assert.equal(unknownRange.rows.length,0);assert.equal(unknownRange.truncated,true);
assert.equal(writes.length,0);

reset();
let before=snapshot();
kind(await promoteCapture(fx,{prior:null},now),"invalid");
kind(await promoteCapture(ghost,{prior:null},now),"stale");
kind(await promoteCapture(hiddenN,{prior:null},now),"stale");
assert.equal(writes.length,0);
const picked=await promoteCapture(a1,{prior:null},now);kind(picked,"saved");
assert.equal(picked.row.taskId,"a");assert.equal(picked.row.text,a1.text);assert.equal(writes.length,1);same(before);
kind(await promoteCapture(a1,{prior:picked.row.id},now),"saved");assert.equal(writes.length,1);
kind(await promoteCapture(a2,{prior:picked.row.id},now),"confirm");assert.equal(writes.length,1);
kind(await promoteCapture(a2,{prior:"stale-id",allowReplace:true},now),"stale");assert.equal(writes.length,1);
kind(await promoteCapture(a2,{prior:picked.row.id,allowReplace:true},now),"saved");
assert.equal((await getResume("a")).row.text,a2.text);assert.equal((await getResume("b")).row,undefined);
same(before);allowedWrites();

reset();before=snapshot();let queries=0;
meta=async()=>({tasks:++queries===1?[{id:"a",title:"标题重复",dropped:false}]:[{id:"b",title:"标题重复",dropped:false}]});
kind(await promoteCapture(a1,{prior:null},now),"stale");assert.equal(writes.length,0);same(before);
reset();db.set(captureKey(a1),{...a1,text:"不同的内容"});
kind(await promoteCapture(a1,{prior:null},now),"stale");assert.equal(writes.length,0);
reset();const alt={...a,rev:"different-archive",runs:[a.runs[0],a.runs[1]+DAY]};db.set(archive(alt),alt);
kind(await promoteCapture(a1,{prior:null},now),"stale");assert.equal(writes.length,0);
reads=[];const split=await search({taskId:"a",query:"矩阵"});
assert.equal(split.rows.length,0);assert.ok(split.unavailable>=2);assert.equal(reads.includes(captureKey(a1)),false);
reset();let visibleChecks=0;
const lostVisibility=await searchCaptures(scope({taskId:"a"}),series,id=>++visibleChecks===1&&id==="a");
assert.equal(lostVisibility.rows.length,0);assert.equal(writes.length,0);
reset();mode="acklost";kind(await promoteCapture(a1,{prior:null},now),"saved");
assert.equal(writes.length,1);allowedWrites();
reset();mode="refused";kind(await promoteCapture(a1,{prior:null},now),"unconfirmed");
assert.equal(writes.length,1);assert.equal((await getResume("a")).row,undefined);
reset();mode="unconfirmed";const pending=await promoteCapture(a1,{prior:null},now);
kind(pending,"unconfirmed");assert.equal(writes.length,1);
mode="normal";assert.equal((await getResume("a")).row.id,pending.row.id);
reset();mode="fork";kind(await promoteCapture(a1,{prior:null},now),"unconfirmed");
assert.equal(writes.length,1);assert.equal((await getResume("a")).conflict,true);
allowedWrites();
console.log("PASS real capture search/promotion: NFKC/CJK, Beijing scope, bounded and flagged results, exact same-title IDs, free/hidden/ambiguous records, no search mutations; explicit safe promotion, stale/missing target and source, unconfirmed recovery and append-only hints.");
