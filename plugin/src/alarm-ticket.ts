import {view,type Round} from "./focus";

const grace=4_000;
export type EndTicket={id:string;rev:string;at:number;kind:"focus"|"break";seen:number};
export function liveDeadline(r:Round|undefined,now:number):Omit<EndTicket,"id"|"rev"|"seen">|undefined{
  if(!r)return;
  const v=view(r,now);
  if(v.clockError)return;
  if(v.mode==="rest"&&r.restUntil!==undefined)return {at:r.restUntil,kind:"break"};
  if(v.mode==="running"&&!v.stopwatch&&v.remaining>0)return {at:now+v.remaining,kind:"focus"};
}
const recent=(t:EndTicket,now:number)=>now>=t.at&&now-t.at<=grace&&t.seen<t.at&&t.at-t.seen<=grace;
export function makeEndGate(){
  let armed:EndTicket|undefined,spent="";
  const key=(t:EndTicket)=>t.id+"|"+t.rev+"|"+t.at+"|"+t.kind;
  function watch(r:Round|undefined,now:number,eligible:boolean){
    const previous=armed;
    if(!r||!eligible){armed=undefined;return}
    if(previous?.kind==="break"&&previous.rev===r.rev&&previous.id===r.id&&r.restUntil===previous.at&&recent(previous,now)&&view(r,now).mode==="finished"){
      armed=undefined;
      const k=key(previous);if(spent!==k){spent=k;return previous}
    }
    const proposed=liveDeadline(r,now);
    armed=proposed?{...proposed,id:r.id,rev:r.rev,seen:now}:undefined;
  }
  function beforeSeal(r:Round|undefined,now:number,eligible:boolean){
    const previous=armed;
    armed=undefined;
    if(!eligible||!r||!previous||previous.kind!=="focus"||previous.id!==r.id||previous.rev!==r.rev||r.closed||!recent(previous,now))return;
    const state=view(r,now);
    if(!state.atLimit||state.spans.at(-1)!==previous.at)return;
    return previous;
  }
  function verified(t:EndTicket|undefined,r:Round|undefined,now:number,eligible:boolean){
    if(!t||!r||!eligible||!r.closed||r.id!==t.id||r.restUntil!==undefined||!recent(t,now))return false;
    const state=view(r,now);
    if(!state.atLimit||state.spans.at(-1)!==t.at)return false;
    const k=key(t);if(spent===k)return false;spent=k;return true;
  }
  return {watch,beforeSeal,verified,discard:()=>{armed=undefined}};
}