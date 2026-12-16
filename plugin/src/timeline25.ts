import {DAY,folderFocusKey} from "./focus";
import {esc,tr} from "./data";
import "./timeline25.css";
import {inAxis,type AxisWindow} from "./journal-297";
export type SpanEvent={key:string;a:number;b:number;taskId?:string;folderId?:string;lane:"focus"|"plan"|"snapshot";conflict?:boolean;running?:boolean};
export const spanKey=(s:{a:number;id:string;source:string;part:number})=>s.a+"|"+s.id+"|"+s.source+"|"+s.part;
export const focused=(s:{a:number;b:number;id:string;source:string;part:number;taskId:string;folderId?:string;conflict:boolean;running:boolean}):SpanEvent=>
  ({key:spanKey(s),a:s.a,b:s.b,taskId:s.conflict||s.folderId?undefined:s.taskId,folderId:s.conflict?undefined:s.folderId,lane:"focus",conflict:s.conflict,running:s.running});
export const stamp25=(ms:number,base:number)=>{
 if(ms===base+DAY)return "24:00";
 const iso=new Date(ms+8*3600_000).toISOString();
 const str=iso.slice(11,23);
 return ms%1000?str:ms%60_000?str.slice(0,8):str.slice(0,5);
};
const namesKey=(n:SpanEvent,t:ReadonlyMap<string,string>)=>n.conflict?tr("归属待核对","Attribution pending"):n.folderId?t.get(folderFocusKey(n.folderId))??tr("文件夹不可用","Folder unavailable"):n.taskId==="free"?tr("自由专注","Free focus"):
  n.taskId?t.get(n.taskId)??tr("原事项不可见","Original task unavailable"):tr("未关联事项","No linked task");
const laneText=(n:SpanEvent)=>n.lane==="focus"?tr("实际专注","Actual focus"):n.lane==="snapshot"?tr("计划快照","Plan snapshot"):tr("计划时段","Planned");
const time=(n:SpanEvent,base:number,live=false)=>stamp25(n.a,base)+(n.running&&!live?tr(" 起"," onward"):"–"+stamp25(n.b,base));
function duration(a:number,b:number){
 const d=b-a,s=Math.floor(d/1000),m=Math.floor(s/60),sec=s%60;
 return d<1000?tr(d+" 毫秒",d+" ms"): (m?m+tr(" 分钟"," min"):"")+(sec? (m?" ":"")+sec+tr(" 秒"," sec"):"");
}
export function segmentButton(n:SpanEvent,base:number,titles:ReadonlyMap<string,string>,className:string,w:AxisWindow={start:base,end:base+DAY}){
 if(n.b<=n.a||n.a<base||n.b>base+DAY)return "";
 const shown=inAxis(n,w);if(!shown)return "";
 const width=w.end-w.start;
 const label=laneText(n)+" · "+time(n,base,true)+" · "+namesKey(n,titles)+(n.running?tr("（进行中）"," (in progress)"):"");
 return '<button type="button" class="'+className+'" data-span25="'+esc(n.key)+'" aria-label="'+esc(label)+'" style="left:'+100*(shown.a-w.start)/width+'%;width:'+100*(shown.b-shown.a)/width+'%"></button>';
}
export function inspectTimeline(root:HTMLElement,tracks:HTMLElement,locate?:(key:string)=>void,correction?:(key:string,open:boolean)=>boolean){
 root.classList.add("inspect25");
 const chooser=document.createElement("details"),legend=document.createElement("summary"),picker=document.createElement("select"),
   pane=document.createElement("div"),heading=document.createElement("strong"),facts=document.createElement("p"),
   action=document.createElement("div"),note=document.createElement("small");
 chooser.className="rangeChooser26";chooser.append(legend,picker);
 const tooltip=document.createElement("div"),tipTitle=document.createElement("strong"),tipTime=document.createElement("div");
 tooltip.className="axisTooltip26";tooltip.hidden=true;tooltip.setAttribute("aria-hidden","true");
 tooltip.append(tipTitle,tipTime);tracks.classList.add("hoverAnchor26");tracks.after(tooltip);
 const button=(text:string)=>{const b=document.createElement("button");b.type="button";b.textContent=text;return b};
 const source=button(tr("打开原事项","Open original task")),jump=button(tr("定位原明细","Find the interval"));
 const adjust=button(tr("修正结束时间","Adjust counted end"));adjust.className="correction28";
 pane.className="eventPane25";pane.hidden=true;pane.append(heading,facts,action,note);action.append(jump,source,adjust);
 root.replaceChildren(pane,chooser);
 note.setAttribute("role","status");note.hidden=true;
 let rows:ReadonlyMap<string,SpanEvent>=new Map(),chosen="",hover="",keyboard="",day=0,options="",busy=false;
 let names:ReadonlyMap<string,string>=new Map();let windowAxis:AxisWindow={start:day,end:day+DAY};
 let pointer: {x:number;y:number}|undefined;
 let pointerExpiry:number|undefined;
 const text=(e:HTMLElement,s:string)=>{if(e.textContent!==s)e.textContent=s};
 const exact=(b:HTMLButtonElement|undefined,k:string)=>!!b&&b.dataset.span25===k;
 const forKey=(k:string)=>tracks.querySelector<HTMLButtonElement>('[data-span25="'+CSS.escape(k)+'"]')??undefined;
 const enclosing=(target:EventTarget|null)=>target instanceof Element?target.closest<HTMLButtonElement>("button[data-span25]")??undefined:undefined;
 const target=(x:number,y:number)=>enclosing(document.elementFromPoint(x,y));
 function eraseHover(){
   clearTimeout(pointerExpiry);pointerExpiry=undefined;hover="";pointer=undefined;tooltip.hidden=true;
 }
 function showHover(){
   if(hover&&(!pointer||!tracks.matches(":hover")||!exact(target(pointer.x,pointer.y),hover)))eraseHover();
   const active=document.activeElement;
   const focused=active instanceof HTMLButtonElement&&active.matches(":focus-visible")&&tracks.contains(active)&&exact(active,keyboard);
   const key=hover||(focused?keyboard:"");
   const marked=key&&rows.get(key),b=key?forKey(key):undefined;
   if(!marked||!b){tooltip.hidden=true;return}
   text(tipTitle,namesKey(marked,names));
   text(tipTime,(!locate||marked.lane!=="focus"?laneText(marked)+" · ":"")+time(marked,day,true)+
     (marked.running?tr(" · 进行中"," · In progress"):""));
   tooltip.dataset.mode=hover?"mouse":"keyboard";
   tooltip.hidden=false;
   const at=b.getBoundingClientRect(),pop=tooltip.getBoundingClientRect();
   const x=Math.max(8,Math.min(innerWidth-pop.width-8,(at.left+at.right-pop.width)/2));
   const above=at.top-pop.height-8;
   const y=above>=8?above:Math.max(8,Math.min(innerHeight-pop.height-8,at.bottom+8));
   tooltip.style.left=x+"px";tooltip.style.top=y+"px";
 }
 function markGeometry(){
   // Reserve only adjacent blank space on EACH lane. Never make an overlapped
   // mark select a neighbour, or turn the whole track into "nearest event".
   const lanes=new Map<HTMLElement,Array<{b:HTMLButtonElement;n:{a:number;b:number}}> >();
   for(const b of tracks.querySelectorAll<HTMLButtonElement>("button[data-span25]")){
     const p=b.parentElement,original=rows.get(b.dataset.span25??"");
     const n=original&&inAxis(original,windowAxis);if(!p||!n)continue;
     const list=lanes.get(p);if(list)list.push({b,n});else lanes.set(p,[{b,n}]);
   }
   for(const [parent,list] of lanes){
     const width=parent.clientWidth;
     list.sort((x,y)=>x.n.a-y.n.a||x.n.b-y.n.b);
     const span=windowAxis.end-windowAxis.start;
     let priorEnd=windowAxis.start;
     for(let i=0;i<list.length;i++){
       const {b,n}=list[i],next=list[i+1]?.n.a??windowAxis.end;
       const extra=width&&n.a>=priorEnd&&n.b<=next?Math.max(0,(4-width*(n.b-n.a)/span)/2):0;
       const before=Math.min(extra,width*(n.a-priorEnd)/(2*span)),after=Math.min(extra,width*(next-n.b)/(2*span));
       const half=width*(n.b-n.a)/(2*span);
       const widen=extra>0&&(before>0||after>0);
       b.classList.toggle("extendedMark26",widen);
       b.classList.toggle("microMark26",widen&&half<.5&&before+half>=.5&&after+half>=.5);
       if(widen){b.style.setProperty("--span-left26",-before+"px");b.style.setProperty("--span-right26",-after+"px")}
       priorEnd=Math.max(priorEnd,n.b);
     }
   }
 }
 const select=(key:string)=>{
   if(!rows.has(key))return;
   if(chosen!==key){note.hidden=true;note.textContent=""}
   chosen=key;eraseHover();render();
 };
 let touch:{id:number;k:string;x:number;y:number}|undefined;
 tracks.addEventListener("pointerdown",e=>{
   if(e.pointerType==="mouse")return;
   const mark=target(e.clientX,e.clientY),k=mark?.dataset.span25;
   touch=k&&mark&&tracks.contains(mark)&&rows.has(k)?{id:e.pointerId,k,x:e.clientX,y:e.clientY}:undefined;
 });
 tracks.addEventListener("pointercancel",e=>{if(touch?.id===e.pointerId)touch=undefined});
 tracks.addEventListener("pointerup",e=>{
   const press=touch;if(!press||press.id!==e.pointerId)return;
   touch=undefined;
   if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<=10&&exact(target(e.clientX,e.clientY),press.k))select(press.k);
 });
 tracks.addEventListener("click",e=>{
   const b=enclosing(e.target),k=b?.dataset.span25;
   if(!k)return;
   if(e instanceof PointerEvent&&e.pointerType&&e.pointerType!=="mouse"&&e.detail&&
     !exact(target(e.clientX,e.clientY),k))return;
   select(k);
 });
 tracks.addEventListener("focusin",e=>{
   const b=enclosing(e.target),k=b?.dataset.span25;
   if(!b||!k)return;
   select(k);keyboard=b.matches(":focus-visible")?k:"";showHover();
 });
 tracks.addEventListener("focusout",()=>{keyboard="";showHover()});
 const moving=(e:PointerEvent)=>{
   if(e.pointerType!=="mouse")return;
   const mark=enclosing(e.target),key=mark?.dataset.span25;
   if(!key||!rows.has(key)){eraseHover();showHover();return}
   hover=key;pointer={x:e.clientX,y:e.clientY};showHover();
   clearTimeout(pointerExpiry);
   // Moving straight out of a sandboxed iframe can lose the browser's leave
   // event and its :hover update. One quiet deadline prevents a stuck tooltip.
   if(hover)pointerExpiry=window.setTimeout(()=>{eraseHover();showHover()},5000);
 };
 tracks.addEventListener("pointerover",moving);
 tracks.addEventListener("pointermove",moving);
 const leaving=()=>{if(hover){eraseHover();showHover()}};
 tracks.addEventListener("pointerleave",leaving);
 tracks.addEventListener("mouseleave",leaving);
 window.addEventListener("mouseout",e=>{
   if(hover&&(!(e.relatedTarget instanceof Node)||!tracks.contains(e.relatedTarget)))leaving();
 },true);
 document.addEventListener("pointermove",e=>{
   if(hover&&e.pointerType==="mouse"&&e.target instanceof Node&&!tracks.contains(e.target))leaving();
 },true);
 window.addEventListener("blur",leaving);
 tracks.addEventListener("keydown",e=>{if(e.key==="Escape"){keyboard="";eraseHover()}});

 window.addEventListener("scroll",()=>{if(hover||keyboard)showHover()},{passive:true,capture:true});
 if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{markGeometry();if(hover||keyboard)showHover()}).observe(tracks);
 picker.onchange=()=>{const v=picker.value;if(v){select(v);chooser.open=false;legend.focus({preventScroll:true})}else{chosen="";note.hidden=true;eraseHover();render()}};
 adjust.onclick=()=>{if(rows.get(chosen)?.lane==="focus")correction?.(chosen,true)};
 jump.onclick=()=>{const x=rows.get(chosen);if(x&&locate&&x.lane==="focus")locate(x.key)};
 source.onclick=async()=>{
   const x=rows.get(chosen),task=x?.taskId;
   if(!task||task==="free"||!names.has(task)||x.conflict||busy)return;
   busy=true;note.hidden=true;render();
   try{
     const d=await nt.data();
     const live=rows.get(x.key);
     if(!d.tasks.some(t=>t.id===task)||!live||live.taskId!==task||live.conflict||chosen!==x.key)throw Error();
     await nt.ui.open(task);
   }catch{
     if(chosen===x.key){note.hidden=false;note.textContent=tr("原事项当前不可见或已变化，没有跳到别的事项。","Original task unavailable; no other item was opened.")}
   }finally{busy=false;render()}
 };
 function render(){
   if(picker.value!==chosen)picker.value=chosen;
   const selected=rows.get(chosen);pane.hidden=!selected;
   text(legend,selected&&rows.size>1?tr("查看其他时段","Choose another range"):tr("查看时段","Choose a range"));
   for(const b of tracks.querySelectorAll<HTMLButtonElement>("button[data-span25]")){
     const s=!!selected&&b.dataset.span25===selected.key;
     if(b.getAttribute("aria-pressed")!==String(s))b.setAttribute("aria-pressed",String(s));
   }
   if(!selected)return;
   text(heading,namesKey(selected,names));
   text(facts,(!locate||selected.lane!=="focus"?laneText(selected)+" · ":"")+time(selected,day,true)+" · "+duration(selected.a,selected.b)+
     (selected.running?tr("（进行中）"," (in progress)"):""));
   jump.hidden=!locate||selected.lane!=="focus";
   source.hidden=!!selected.conflict||!selected.taskId||selected.taskId==="free"||!names.has(selected.taskId);
   source.disabled=busy;
   adjust.hidden=selected.lane!=="focus"||!correction?.(selected.key,false);
 }
 return {change:select,update(dayStart:number,spans:readonly SpanEvent[],titles:ReadonlyMap<string,string>,window?:AxisWindow){
   windowAxis=window??{start:dayStart,end:dayStart+DAY};
   if(day!==dayStart){day=dayStart;chosen=keyboard="";eraseHover();note.hidden=true;chooser.open=false}
   names=titles;rows=new Map(spans.map(r=>[r.key,r]));
   if(!rows.has(chosen))chosen="";
   if(!rows.has(hover))eraseHover();
   if(!rows.has(keyboard))keyboard="";
   root.hidden=!rows.size;
   picker.setAttribute("aria-label",tr("选择精确时段","Choose an exact range"));
   const list=[...rows.values()].map(x=>[x.key,time(x,day,true)+(!locate||x.lane!=="focus"?" · "+laneText(x):"")+" · "+namesKey(x,names)]);
   const stamp=JSON.stringify([nt.context.language,list]);
   if(stamp!==options){
     options=stamp;picker.replaceChildren(new Option(tr("请选择时段","Choose a range"),""),...list.map(([k,v])=>new Option(v,k)));
   }
   markGeometry();
   render();
   if(hover||keyboard)showHover();
 }};
}
