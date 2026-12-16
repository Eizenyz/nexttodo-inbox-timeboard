import type {DayStat,Interval} from "./ledger";
import {DAY,focusOwnerKey} from "./focus";

export type Filter = "all"|"free"|"conflict"|"unavailable"|`task:${string}`;
export type JournalRow = Interval & {day:string};
type Tr=(zh:string,en:string)=>string;
export function matchFilter(r:Interval,f:Filter,titles:ReadonlyMap<string,string>){
  if(f==="all")return true;
  if(f==="conflict")return r.conflict;
  if(r.conflict)return false;
  if(f==="free")return !r.folderId&&r.taskId==="free";
  if(f==="unavailable")return focusOwnerKey(r)!=="free"&&!titles.has(focusOwnerKey(r));
  return focusOwnerKey(r)===f.slice(5)&&titles.has(focusOwnerKey(r));
}
export function journalRows(days:readonly DayStat[],f:Filter,titles:ReadonlyMap<string,string>){
  return days.flatMap(d=>d.spans.filter(r=>matchFilter(r,f,titles)).map(r=>({...r,day:d.day})));
}
export function filterChoices(days:readonly DayStat[],titles:ReadonlyMap<string,string>,tr:Tr){
  const rows=days.flatMap(d=>d.spans),out=new Map<Filter,string>([["all",tr("全部时段","All intervals")]]);
  if(rows.some(r=>!r.conflict&&focusOwnerKey(r)==="free"))out.set("free",tr("自由专注","Untitled focus"));
  const ids=[...new Set(rows.filter(r=>!r.conflict&&focusOwnerKey(r)!=="free"&&titles.has(focusOwnerKey(r))).map(focusOwnerKey))];
  for(const id of ids.sort((a,b)=>titles.get(a)!.localeCompare(titles.get(b)!)))out.set(("task:"+id) as Filter,titles.get(id)!);
  if(rows.some(r=>!r.conflict&&focusOwnerKey(r)!=="free"&&!titles.has(focusOwnerKey(r))))out.set("unavailable",tr("归属不可见","Unavailable assignment"));
  if(rows.some(r=>r.conflict))out.set("conflict",tr("归属待核对","Attribution pending"));
  return out;
}
const stamp=(ms:number)=>new Date(ms+DAY/3).toISOString().slice(0,-1).replace("T"," ");
// Treat user-controlled titles as text, even when a spreadsheet trims whitespace.
// Always quote fields, double quotes inside fields, keep CRLF only as row separators.
const csvCell=(s:string)=>{
  const clean=s.replace(/\r\n?|\n/g," ").replace(/\u0000/g,"");
  const protectedCell=/^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\uFEFF]*[=+\-@＝＋－＠]/u.test(clean)||/^[\r\n\t]/.test(s)?"'"+clean:clean;
  return '"'+protectedCell.replaceAll('"','""')+'"';
};
export function intervalSource(r:Interval,tr:Tr){
  if(r.conflict)return tr("归属待核对","Attribution pending");
  if(r.source==="manual")return tr("补记","Manual");
  if(r.source==="extra")return tr("到点后补记","Confirmed extra focus");
  if(r.overlap||!r.id)return tr("合并计时区间","Merged intervals");
  return tr("计时","Timer");
}
function rowTitle(r:JournalRow,titles:ReadonlyMap<string,string>,tr:Tr){
  if(r.conflict)return tr("归属待核对","Attribution pending");
  if(r.folderId)return titles.get(focusOwnerKey(r))??tr("文件夹不可用","Folder unavailable");
  if(r.taskId==="free")return tr("自由专注","Untitled focus");
  return titles.get(r.taskId)??tr("事项已移除或不可见","Removed or unavailable");
}
export function makeCsv(rows:readonly JournalRow[],titles:ReadonlyMap<string,string>,withTitles:boolean,tr:Tr){
  const folders=rows.some(r=>!!r.folderId);
  const header=[tr("归属日期","Day"),tr("开始（北京时间）","Start (UTC+8)"),tr("结束（北京时间）","End (UTC+8)"),
    tr("时长（秒）","Duration (seconds)"),tr("来源","Source"),folders?tr("归属类别","Assignment category"):tr("事项类别","Task category")];
  if(withTitles)header.push(folders?tr("事项或文件夹","Task or folder"):tr("事项标题","Task title"));
  const table=[header,...rows.map(r=>{
    const kind=r.conflict?tr("待核对","Pending"):r.folderId?tr("只关联文件夹","Folder only"):r.taskId==="free"?tr("自由","Unlinked"):titles.has(r.taskId)?tr("有关联","Linked"):tr("不可见","Unavailable");
    const row=[r.day,stamp(r.a),stamp(r.b),String((r.b-r.a)/1000),intervalSource(r,tr),kind];
    if(withTitles)row.push(rowTitle(r,titles,tr));
    return row;
  })];
  return table.map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
}
