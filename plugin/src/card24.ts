import {aggregate,type Config} from "./studio-data";
import {bjDay,checkedHistory,readHead,MINUTE} from "./focus";
import {readManual} from "./focus-backfill";
import {readExclusions,applyExclusions} from "./focus-exclusion";
import {readCorrections,projectCorrections} from "./focus-correction";
import {tr} from "./data";

export function cardProgress(){
 let rev=0,job=0;
 let cache=new Map<string,string>();
 const paint=()=>{
   for(const node of document.querySelectorAll<HTMLElement>(".task[data-id] .time24")){
     const id=node.closest<HTMLElement>(".task")!.dataset.id!;
     const text=cache.get(id)??"";
     if(node.textContent!==text)node.textContent=text;
     node.hidden=!text;
   }
 };
 const update=async(n:number)=>{
   try{
     const head=await readHead();
     const [history,manual,mask,keys]=await Promise.all([checkedHistory("1900-01-01",head),readManual(),readExclusions(),nt.storage.keys()]);
     const kept=applyExclusions(history.records,mask,head);
     if(n!==rev)return;
     if(history.unavailable||manual.unavailable||manual.conflicts||kept.unavailable)throw Error();
     const now=Date.now(),year=Number(bjDay(now).slice(0,4));
     const input=[...kept.records,...manual.rounds,...(head?[head]:[])], corrections=await readCorrections(input);
     if(n!==rev)return;
     if(corrections.partial)throw Error("Unverified corrections");
     const {counts}=aggregate(projectCorrections(input,corrections),now,year);
     const prefix="studio:task:v1:";
     const prefs=new Map<string,Config>();
     const sub=keys.filter(k=>k.startsWith(prefix));
     for(let i=0;i<sub.length;i+=12){
       if(n!==rev)return;
       await Promise.all(sub.slice(i,i+12).map(async k=>{
         const c=await nt.storage.get(k) as Config|null;
         if(c&&(c.minutes||c.rounds))prefs.set(k.slice(prefix.length),c);
       }));
     }
     const chips=new Map<string,string>();
     for(const id of new Set([...counts.keys(),...prefs.keys()])){
       const stat=counts.get(id),p=prefs.get(id),m=Math.floor((stat?.ms??0)/MINUTE);
       const rounds=String(stat?.rounds??0)+(p?.rounds?"/"+p.rounds:"")+tr(" 轮"," rounds");
       chips.set(id,"🍅 "+rounds+" · "+m+(p?.minutes?"/"+p.minutes:"")+" min");
     }
     if(n===rev){cache=chips;paint()}
   }catch{if(n===rev){cache.clear();paint()}}
 };
 return ()=>{paint();clearTimeout(job);const n=++rev;job=window.setTimeout(()=>void update(n),350)};
}
