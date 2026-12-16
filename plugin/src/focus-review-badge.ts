import {bjDay,checkedHistory,DAY,midnight,type Round} from "./focus";
import {searchCaptures} from "./focus-note-search";
import {readCaptureTriage} from "./focus-triage";

type Tr=(zh:string,en:string)=>string;
type State={ready:boolean;round?:Round;running:boolean};
export function installReviewBadge(button:HTMLButtonElement,tr:Tr,pick:()=>State,open:()=>void){
  let seq=0, loading=false, mark="",cache=0,sig="",start=0,oldStatus="";
  button.type="button";button.hidden=true;button.setAttribute("aria-haspopup","dialog");
  button.onclick=open;
  function paint(){
    const s=pick();
    button.hidden=!s.ready||s.running||(!cache&&!mark);
    if(!button.hidden){
      const v=cache?tr("待处理 ","To review ")+cache+(mark?"+":"")+tr(" 条","") :tr("查看待处理","Review notes");
      if(v!==oldStatus){button.textContent=v;oldStatus=v}
      button.title=tr("截至今天的近 7 天随手记；不会自动弹出。","Notes from the past 7 days through today. Does not pop open.");
      button.setAttribute("aria-label",v+" · "+tr("近 7 天随手记","past 7 days of notes"));
    }
  }
  async function refresh(force=false){
    const s=pick();
    if(!s.ready||s.running){paint();return}
    const day=bjDay(Date.now()), key=day+"|"+(s.round?.rev??"");
    if(!force&&(loading||sig===key&&Date.now()-start<4000)){paint();return}
    sig=key;start=Date.now();loading=true;const n=++seq;
    try{
      const from=bjDay(midnight(day)-6*DAY),[h,data]=await Promise.all([checkedHistory(from,s.round),nt.data()]);
      const ids=new Set(data.tasks.map(t=>t.id)),rounds=[...h.records,...(s.round?[s.round]:[])];
      const captures=await searchCaptures({from,to:day,limit:60},rounds,id=>id==="free"||ids.has(id));
      if(captures.kind!=="ok")throw Error("Capture listing not readable");
      const verified=await readCaptureTriage(captures.rows,rounds);
      if(n!==seq)return;
      cache=captures.rows.filter(row=>verified.rows.get(row.id)?.state==="pending").length;
      // Don't show a numeric zero when relevant rows or unseen pages could not
      // be checked. /label communicates that the result isn't the full set.
      mark=captures.more||captures.truncated||captures.unavailable||verified.unavailable||h.unavailable||
        captures.rows.some(r=>!verified.rows.has(r.id)||verified.rows.get(r.id)?.state==="unavailable")?"partial":"";
    }catch{if(n===seq){cache=0;mark="partial"}}
    finally{if(n===seq){loading=false;paint()}}
  }
  return {paint,refresh};
}