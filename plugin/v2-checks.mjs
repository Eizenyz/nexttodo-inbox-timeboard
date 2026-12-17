import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
registerHooks({resolve(s,c,n){return n(s.startsWith('./')&&!s.endsWith('.ts')?s+'.ts':s,c)}});
const db=new Map();
globalThis.nt={context:{language:"zh"},ui:{confirm:async()=>false},storage:{get:async k=>db.get(k),keys:async()=>[...db.keys()],set:async(k,v)=>db.set(k,v)},id:()=>"x"};
const {Board}=await import('./src/data.ts'),{freeTimes,stillFree,capacity,suggest,defaults,allowSlot,workKey}=await import('./src/calendar-gaps2911.ts');
const {addFollowup,currentBlocks}=await import('./src/focus-next-block.ts');
const {activeSpans}=await import('./src/ledger.ts'),{insights24}=await import('./src/analysis24.ts'),{midnight}=await import('./src/focus.ts');
const d="2026-12-16",m=60000,t=midnight(d);
const a={id:'A',title:'A',folder_id:null,done_at:null,dropped:false,status:'ready'};
const b={...a,id:"B",start:d,start_time:"15:00",due:{date:d,time:"16:00"}};
nt.data=async()=>({tasks:[a,b],shares:[],dependencies:[],folders:[]});
const board=new Board(await nt.data());
const slot={day:d,from:"15:15",to:"15:45"};
assert.equal(await stillFree(board,slot,()=>new Date(2026,11,16,9)),false);
assert.equal(await allowSlot(slot),false);
const x={id:"s-a",taskId:"A",runs:[t-10*m,t-5*m,t+25*m,t+30*m],closed:true,limit:0,rev:"a"};
assert.equal(await addFollowup(x,slot,t+14*60*m),"stale");assert.equal(db.size,0);
const c={...a,status:"waiting"};
assert.equal(currentBlocks(new Board({tasks:[c,b],shares:[],dependencies:[{before:'B',after:'A'}],folders:[]}),new Map([["A",[{key:"plan:A",value:{day:d,from:"09:00",to:"10:00"}}]]]),t+9*60*m).length,0);
const early=()=>new Date(2026,11,15,12);
assert.equal((await freeTimes(board,d,45,early))[0].from,"09:00");
db.set(workKey,{hours:[{a:0,b:1440}],buffer:0});
const late=new Board({tasks:[{...b,start_time:"23:00",due:{date:"2026-12-17",time:"01:00"}}],shares:[],dependencies:[],folders:[]});
assert.equal((await freeTimes(late,"2026-12-17",30,early))[0].from,"01:00");
assert.equal(await stillFree(late,{day:d,from:"23:00",to:"23:30"},early),false);
const days=activeSpans([x],t+50*m,d,2).stats;
assert.deepEqual(days.map(v=>insights24(days,[x],v.day,t+50*m,new Map()).pause/m),[5,25]);
const z={...x,runs:[t-25*m,t],limit:25*m},stats=activeSpans([z],t+50*m,d,2).stats;
assert.deepEqual(stats.map(v=>insights24(stats,[z],v.day,t+50*m,new Map([["flow24:score:s-a",5]])).ratings),[0,1]);
let seed=225;
for(let i=0;i<400;i++){
 const random=()=>((seed=seed*16807%2147483647)%1390);
 const blocks=Array.from({length:7},()=>{const a=random();return {a,b:a+30}});
 const expected=Array.from({length:1440},(_,k)=>k).filter(n=>defaults.hours.some(h=>h.a<=n&&n<h.b)&&!blocks.some(s=>s.a-10<=n&&n<s.b+10));
 assert.equal(capacity(blocks,defaults).free,expected.length);
 for(const s of suggest(d,30,0,blocks,defaults)){
 const n=+s.from.slice(0,2)*60+(+s.from.slice(3));for(let j=n;j<n+30;j++)assert(expected.includes(j));
 }
}
console.log('PASS status and follow-up, working hours and buffers, 400 independent minute-grid oracles, overnight split and midnight rating');



