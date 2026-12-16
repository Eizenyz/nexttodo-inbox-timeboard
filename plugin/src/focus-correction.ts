import {bjDay,readHead,checkedHistory,timerLimit,view,focusOwnerKey,type Round} from "./focus";
import {readTails,extraIntervals,type TailBook} from "./focus-extra";

const prefix="focus:correct-end:v1:";
const session=/^s-[A-Za-z0-9_-]{1,90}$/;
const token=/^[A-Za-z0-9_-]{1,100}$/;
type Event={v:1;id:string;tip:string;parent:string|null;fact:string;end:number|null};
export type CorrectionRow={raw:Round;tip?:string;end?:number;unavailable?:true};
export type CorrectionBook={rows:Map<string,CorrectionRow>;partial:number;stamp:string;tails:TailBook};
const keyOf=(e:Pick<Event,"id"|"tip">)=>prefix+e.id+":"+e.tip;
const int=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<8e15;
const fingerprint=(r:Round)=>JSON.stringify([focusOwnerKey(r),r.stage?.key,r.stage?.day,r.stage?.from,r.stage?.to,timerLimit(r),view(r,r.runs.at(-1)!).spans]);
export const isCorrectable=(r:Round)=>r.closed&&session.test(r.id)&&r.runs.some((x,i)=>i%2===1&&x>r.runs[i-1]);
export function corrected<T extends Round>(raw:T,end:number):T|undefined{
  if(!isCorrectable(raw)||!int(end)||end<=raw.runs[0]||end>=raw.runs.at(-1)!)return;
  const runs:number[]=[];
  for(let i=0;i<raw.runs.length;i+=2){
    const a=raw.runs[i],b=Math.min(end,raw.runs[i+1]);
    if(b>a)runs.push(a,b);
  }
  return runs.length?{...raw,runs}:undefined;
}
function decode(key:string,raw:unknown):Event|undefined{
  if(!raw||typeof raw!=="object")return;
  const e=raw as Partial<Event>;
  if(e.v!==1||typeof e.id!=="string"||!session.test(e.id)||typeof e.tip!=="string"||!token.test(e.tip)||
    keyOf(e as Event)!==key||!(e.parent===null||typeof e.parent==="string"&&token.test(e.parent)&&e.parent!==e.tip)||
    typeof e.fact!=="string"||!e.fact||e.fact.length>200_000||!(e.end===null||int(e.end))||
    Object.keys(e).sort().join(",")!=="end,fact,id,parent,tip,v")return;
  return e as Event;
}
export async function readCorrections(records:readonly Round[]):Promise<CorrectionBook>{
  const rows=new Map<string,CorrectionRow>(), variants=new Set<string>();
  for(const r of records){
    if(!session.test(r.id))continue;
    const previous=rows.get(r.id);
    if(previous&&(!isCorrectable(r)||fingerprint(r)!==fingerprint(previous.raw)))variants.add(r.id);
    if(isCorrectable(r))rows.set(r.id,{raw:r});
  }
  for(const id of variants){const row=rows.get(id);if(row)row.unavailable=true}
  let partial=0;
  let keys:string[],allKeys:string[];
  try{allKeys=[...new Set(await nt.storage.keys())];keys=allKeys.filter(k=>k.startsWith(prefix)&&rows.has(k.slice(prefix.length).split(":",1)[0])).sort()}
  catch{return {rows:new Map([...rows].map(([id,row])=>[id,{...row,unavailable:true}])),partial:1,stamp:"unread",tails:{rows:new Map(),broken:new Set()}}}
  const trails=new Map<string,Map<string,Event>>();
  for(let i=0;i<keys.length;i+=20)await Promise.all(keys.slice(i,i+20).map(async k=>{
    const id=k.slice(prefix.length).split(":",1)[0], row=rows.get(id)!;
    let e:Event|undefined;
    try{e=decode(k,await nt.storage.get(k))}catch{}
    if(!e||e.fact!==fingerprint(row.raw)||(e.end!==null&&!corrected(row.raw,e.end))){row.unavailable=true;return}
    const chain=trails.get(id)??new Map<string,Event>();chain.set(e.tip,e);trails.set(id,chain);
  }));
  for(const [id,row] of rows){
    const chain=trails.get(id);
    if(chain&&!row.unavailable){
      const children=new Map<string|null,Event>();
      for(const event of chain.values()){
        if(children.has(event.parent)||event.parent!==null&&!chain.has(event.parent)){row.unavailable=true;break}
        children.set(event.parent,event);
      }
      let tip=children.get(null), size=0;
      while(tip&&++size<=chain.size&&children.has(tip.tip))tip=children.get(tip.tip);
      if(size!==chain.size||!tip)row.unavailable=true;
      if(!row.unavailable&&tip){row.tip=tip.tip;row.end=tip.end??undefined}
    }
    if(row.unavailable&&keys.some(k=>k.startsWith(prefix+id+":")))partial++;
  }
  const tails=await readTails(records,allKeys);
  const trimmed=new Set([...rows].filter(([,r])=>!r.unavailable&&r.end!==undefined).map(([id])=>id));
  const withheld=extraIntervals(records,records,tails,trimmed).withheld;
  return {rows,partial:partial+tails.broken.size+withheld.size,stamp:JSON.stringify([keys,[...tails.rows.values()].map(r=>r.tip),[...tails.broken]]),tails};
}
export function projectCorrections<T extends Round>(rounds:readonly T[],book:CorrectionBook|undefined,now=Date.now()){
  const projected=rounds.map(r=>{
    const row=book?.rows.get(r.id);
    return row&&!row.unavailable&&row.end!==undefined&&fingerprint(row.raw)===fingerprint(r)?corrected(r,row.end)??r:r;
  });
  if(!book)return projected;
  const trimmed=new Set([...book.rows].filter(([,r])=>!r.unavailable&&r.end!==undefined).map(([id])=>id));
  return [...projected,...extraIntervals(rounds,projected,book.tails,trimmed,now).extra];
}
let writing=false;
export async function writeCorrection(raw:Round,end:number|null,expected?:string){
  if(writing||!isCorrectable(raw)||end!==null&&!corrected(raw,end))return "ineligible";
  writing=true;
  let attempted=false;
  const fact=fingerprint(raw);
  const live=async()=>{
    const head=await readHead(),store=await checkedHistory(bjDay(raw.runs.at(-1)!),head);
    if(store.unavailable)throw Error("Incomplete journal");
    const copies=[...store.records,...(head?[head]:[])].filter(r=>r.id===raw.id);
    if(!copies.length||copies.some(r=>!isCorrectable(r)||fingerprint(r)!==fact))return;
    const b=await readCorrections(copies);
    if(b.tails.broken.has(raw.id)||b.tails.rows.get(raw.id)?.end!=null)return;
    return b.rows.get(raw.id);
  };
  try{
    const before=await live();
    if(!before||before.unavailable||before.tip!==expected||(before.end??null)===end)return "stale";
    const e:Event={v:1,id:raw.id,tip:nt.id(),parent:expected??null,fact,end}, key=keyOf(e);
    if(!token.test(e.tip)||(await nt.storage.get(key))!=null)return "stale";
    const fresh=await live();
    if(!fresh||fresh.unavailable||fresh.tip!==expected)return "stale";
    attempted=true;
    try{await nt.storage.set(key,e)}catch{/* An interrupted write may have succeeded. */}
    const after=await live();
    return after&&!after.unavailable&&after.tip===e.tip&&(after.end??null)===end?"saved":"unconfirmed";
  }catch{return attempted?"unconfirmed":"unavailable"}
  finally{writing=false}
}
