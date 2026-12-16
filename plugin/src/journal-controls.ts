import {filterChoices,journalRows,makeCsv,type Filter,type JournalRow} from "./focus-export";
import type {DayStat} from "./ledger";
type Tr=(zh:string,en:string)=>string;

export function journalControls(tr:Tr, duration:(ms:number,seconds?:boolean)=>string,onChange:()=>void){
  const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T;
  const pick=$<HTMLSelectElement>("journalFilter"),open=$<HTMLButtonElement>("csvOpen");
  const dialog=$<HTMLDialogElement>("csvDialog"),names=$<HTMLInputElement>("csvNames"),csv=$<HTMLTextAreaElement>("csvText");
  let values=new Map<Filter,string>(),titles:ReadonlyMap<string,string>=new Map(),scope="",incomplete=false,optionKey="",rows:JournalRow[]=[];
  let exportRows:JournalRow[]=[],exportScope="",exportPartial=false,exportFilter="",active:Filter="all",csvValue="";
  const text=(id:string,value:string)=>{if($(id).textContent!==value)$(id).textContent=value};
  const controls=()=>{
    text("journalFilterLabel",tr("时段筛选","Filter"));
    text("csvOpen",tr("CSV 预览","CSV preview"));
    text("csvHeading",tr("预览 CSV","Preview CSV"));
    text("csvNamesText",tr("包含当前可见任务的标题","Include currently visible task titles"));
    text("csvHelp",tr("这是按当前筛选得出的已核算时段，不是原始备份。全选并复制，再保存为 UTF‑8 的 .csv 文件。","These are computed intervals, not a raw backup. Select all, copy, then save a UTF-8 .csv file."));
    text("csvSelect",tr("全选 CSV","Select CSV text"));
    $("csvClose").setAttribute("aria-label",tr("关闭","Close"));
  };
  function exportView(){
    const reading=exportRows.reduce((ms,r)=>ms+r.b-r.a,0);
    text("csvScope",exportScope+" · "+exportFilter+" · "+exportRows.length+tr(" 个时段 · "," ranges · ")+duration(reading,true)+
      (exportPartial?tr(" · 仅已读取记录"," · readable records only"):""));
    const payload=makeCsv(exportRows,titles,names.checked,tr);
    if(payload!==csvValue){csvValue=payload;csv.value=payload}
  }
  pick.onchange=()=>{
    if(!values.has(pick.value as Filter))return;
    active=pick.value as Filter;onChange();
  };
  open.onclick=()=>{
    if(!rows.length||dialog.open)return;
    exportRows=rows.slice();exportScope=scope;exportPartial=incomplete;
    exportFilter=values.get(active)??tr("全部时段","All intervals");
    names.checked=false;exportView();dialog.showModal();
  };
  names.onchange=exportView;
  $("csvSelect").onclick=()=>{csv.focus();csv.select()};
  $("csvClose").onclick=()=>dialog.close();
  return {controls,
    update(stats:readonly DayStat[],namesOf:ReadonlyMap<string,string>,visibleScope:string,partial:boolean){
      titles=namesOf;scope=visibleScope;incomplete=partial;
      values=filterChoices(stats,titles,tr);
      if(!values.has(active))active="all";
      const next=JSON.stringify([...values]);
      if(optionKey!==next){
        pick.replaceChildren(...[...values].map(([id,label])=>new Option(label,id)));
        optionKey=next;
      }
      if(pick.value!==active)pick.value=active;
      pick.disabled=values.size===1;
      rows=journalRows(stats,active,titles);open.disabled=!rows.length;
      text("journalFilterNote",active==="all"?"":tr("已筛选 ","Filtered ")+rows.length+tr(" 个时段 · "," ranges · ")+
        duration(rows.reduce((ms,r)=>ms+r.b-r.a,0),true)+tr("。总览不变。","; totals unchanged."));
      $("journalFilterNote").hidden=active==="all";
      if(dialog.open)exportView(); // Forget vanished titles even while previewing an older snapshot.
      return active;
    }
  };
}
