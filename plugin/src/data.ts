import { onDay, slotOf, type Plans } from "./meta";
import type { Data, Folder } from "@nexttodo/plugin";
export type Item=Data["tasks"][number];
export type Scope=string|null;
export const tr=(zh:string,en:string)=>nt.context.language==="en"?en:zh;
export const pad=(n:number)=>String(n).padStart(2,"0");
export const dateOf=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const today=()=>dateOf(new Date());
export const plus=(d:string,n:number)=>{const day=new Date(d+"T12:00:00");day.setDate(day.getDate()+n);return dateOf(day)};
export const time=(n:number)=>pad(Math.floor(n/60))+":"+pad(n%60);
export const minutes=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3));
export const esc=(v:string)=>v.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
export const open=(t:Item)=>t.done_at===null&&!t.dropped&&t.status!=="done"&&t.status!=="dropped";


export class Board {
  folders=new Map<string,Folder>();
  paths=new Map<Scope,Folder[]>();
  tasks=new Map<string,Item>();
  private prereq=new Map<string,number>();
  constructor(public data:Data){
    for(const f of data.folders)this.folders.set(f.id,f);
    for(const t of data.tasks)if(open(t))this.tasks.set(t.id,t);
    for(const link of data.dependencies)if(this.tasks.has(link.before))this.prereq.set(link.after,(this.prereq.get(link.after)??0)+1);
  }
  parents(id:Scope){
    const known=this.paths.get(id);
    if(known)return known;
    const chain:Folder[]=[];
    let f=id?this.folders.get(id):undefined;
    while(f&&!chain.includes(f)){
      chain.unshift(f);
      f=f.parent_id?this.folders.get(f.parent_id):undefined;
    }
    this.paths.set(id,chain);
    return chain;
  }
  path(id:Scope){return id===null?tr("根目录","Root"):this.parents(id).map(f=>f.name).join(" / ")}
  shared(id:Scope){return this.data.shares.find(s=>s.members.length && this.parents(id).some(f=>f.id===s.folder_id))}
  locked(id:Scope){
    if(id&&!this.folders.has(id))return true;
    return this.parents(id).some(f=>f.plugin&&f.plugin.access!=="edit")||!!this.shared(id)?.viewers.includes(this.data.user.id);
  }
  inbox():Scope{
    const found=this.data.folders.filter(f=>/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\s\d.、_#\-·\uFE0F\u200D]*(收集箱|收件箱|inbox)$/iu.test(f.name.trim())&&!this.shared(f.id)&&!this.locked(f.id));
    return found.length===1?found[0].id:null;
  }
  group(scope:Scope){
    const groups=new Map<Scope,Item[]>();
    for(const t of this.tasks.values()){
      const id=t.folder_id;
      if(scope&&!this.parents(id).some(f=>f.id===scope))continue;
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id)!.push(t);
    }
    const order=(id:Scope)=>this.parents(id).map(f=>f.sort_key+"~"+f.name).join("/");
    return [...groups.entries()].sort(([a],[b])=>order(a).localeCompare(order(b))).map(([id,items])=>{
      items.sort((a,b)=>a.sort_key<b.sort_key?-1:a.sort_key>b.sort_key?1:a.created_at-b.created_at);
      return {id,items,depth:Math.max(0,this.parents(id).length-this.parents(scope).length)};
    });
  }
  pending(id:string){return this.prereq.get(id)??0}
  reason(t:Item){
    if(this.locked(t.folder_id))return tr("只读文件夹","Read-only folder");
    if(t.due_after)return tr("相对截止，请在原事项中调整","Relative due date: edit in NextTodo");
    if(t.due?.repeat||t.paused||t.status==="paused")return tr("重复或暂停事项，请在原事项中调整","Repeating or paused: edit in NextTodo");
    if(t.due&&Object.keys(t.due).some(k=>!["date","time","reminders"].includes(k)))return tr("特殊截止规则，请在原事项中调整","Special deadline: edit in NextTodo");
    return "";
  }
}
// Only an explicit soft plan or a *same-day* native pair occupies time.
// A Wednesday start and a Friday deadline say nothing about Thursday.
export type Interval={t:Item;start:number;end:number;soft:boolean;key:string};
export function dayIntervals(tasks:Iterable<Item>,day:string,plans:Plans) {
  const periods:Interval[]=[];
  for(const t of tasks){
    const timed=onDay(plans,t.id,day).filter(p=>slotOf(p.value));
    for(const entry of timed){
      const p=slotOf(entry.value)!;
      periods.push({t,start:minutes(p.from),end:minutes(p.to),soft:true,key:entry.key});
    }
    if(t.start===day&&t.start_time&&t.due?.date===day&&t.due.time){
      const start=minutes(t.start_time),end=minutes(t.due.time);
      const identical=timed.some(e=>{const p=slotOf(e.value)!;return p.from===t.start_time&&p.to===t.due?.time});
      if(end>start&&!identical)periods.push({t,start,end,soft:false,key:"native:"+t.id});
    }
  }
  return periods.sort((a,b)=>a.start-b.start||a.end-b.end);
}
export function overlaps(periods:Interval[], key:string|undefined, id:string, start:number, end?:number) {
  return periods.filter(p=>p.key!==key && (p.soft||p.t.id!==id||p.start!==start||p.end!==end) && start<p.end && (end!==undefined&&end>start ? p.start<end : p.start<=start));
}
export type NativePoint={day:string;from:string};
// A native date/time alone is an anchor, not a duration or a deadline.
export function originalPoint(t:Item,day:string):NativePoint|undefined {
  if(t.start!==day||!t.start_time||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.start_time))return;
  if(t.due?.date===day&&t.due.time&&t.due.time>t.start_time)return;
  return {day,from:t.start_time};
}
export type Timed=Interval & {col:number;cols:number;until?:number;originalStart?:boolean};
// Reserve enough pixels for a handle. A minimum height is never a duration.
export function lanes(items:Item[],day:string,periods:Interval[]) {
  const rows:Timed[]=periods.map(p=>({...p,end:Math.max(p.start+23,p.end),until:p.end,col:0,cols:1}));
  const plansAtStart=new Map<string,Map<number,Timed>>();
  for(const row of rows){
    if(!row.soft)continue;
    const times=plansAtStart.get(row.t.id)??new Map<number,Timed>();
    if(!times.has(row.start))times.set(row.start,row);
    plansAtStart.set(row.t.id,times);
  }
  for(const t of items){
    const point=originalPoint(t,day);if(!point)continue;
    const start=minutes(point.from), plan=plansAtStart.get(t.id)?.get(start);
    if(plan){plan.originalStart=true;continue}
    // This height is solely a hit area; the dashed top edge alone marks the exact time.
    rows.push({t,start,end:start+21,key:"native:"+t.id,col:0,cols:1,soft:false});
  }
  rows.sort((a,b)=>a.start-b.start||a.end-b.end);
  let active:Timed[]=[], group:Timed[]=[];
  let width=0;
  const flush=()=>{for(const prev of group)prev.cols=width;group=[];width=0};
  for(const row of rows){
    active=active.filter(p=>p.end>row.start);
    if(!active.length)flush();
    while(active.some(p=>p.col===row.col))row.col++;
    active.push(row);group.push(row);
    width=Math.max(width,row.col+1);
  }
  flush();
  return rows;
}
