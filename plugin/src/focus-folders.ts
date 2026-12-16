
import {folderFocusKey,folderIdFromKey,type Target} from "./focus";
import type {Board} from "./data";
import type {DayStat} from "./ledger";

type Tr=(zh:string,en:string)=>string;
export function focusFolderPath(board:Board,id:string){
 const chain=board.parents(id);
 if(!chain.length||chain.at(-1)?.id!==id||chain[0].parent_id!==null||chain.some(f=>f.plugin)||
   board.data.shares.some(s=>s.members.length&&chain.some(f=>f.id===s.folder_id))||board.locked(id))return;
 return chain;
}
export function focusFolderChoices(board:Board){
 return new Map([...board.folders.keys()].map(id=>[id,focusFolderPath(board,id)] as const)
  .filter((v):v is [string,NonNullable<ReturnType<typeof focusFolderPath>>]=>!!v[1])
  .map(([id,chain])=>[id,chain.map(f=>f.name).join(" / ")] as const).sort((a,b)=>a[1].localeCompare(b[1])));
}
export function focusOwnerNames(board:Board,names=new Map(board.data.tasks.filter(t=>!t.dropped).map(t=>[t.id,t.title])),tr:Tr=(_z,e)=>e){
 const all=new Map(names);
 for(const [id,name] of focusFolderChoices(board))all.set(folderFocusKey(id),tr("文件夹：","Folder: ")+name);
 return all;
}
export function focusOwnerLabel(w:{taskId:string;folderId?:string},names:ReadonlyMap<string,string>,tr:Tr){
 return w.folderId?names.get(folderFocusKey(w.folderId))??tr("文件夹不可用","Folder unavailable"):
 w.taskId==="free"?tr("自由专注","Untitled focus"):names.get(w.taskId)??tr("事项已移除或不可见","Task unavailable");
}
/** Project credit is a union of disjoint ledger intervals. In multi-owner
 overlaps credit only ancestors shared by every verified current attribution. */
export function projectFolderUsage(days:Iterable<DayStat>,board:Board){
 const usage=new Map<string,number>(),cache=new Map<string,Set<string>>();
 const tasks=new Map(board.data.tasks.filter(t=>!t.dropped).map(t=>[t.id,t]));
 const ancestors=(key:string)=>{
  const saved=cache.get(key);if(saved)return saved;
  const folder=folderIdFromKey(key),task=tasks.get(key);
  const chain=folder?focusFolderPath(board,folder):task?board.parents(task.folder_id):undefined;
  const keys=new Set(chain?["root",...chain.map(f=>f.id)]:[]);
  cache.set(key,keys);return keys;
 };
 for(const d of days)for(const s of d.spans){
  if(s.identityConflict||s.conflict&&!s.owners?.length)continue;
  const owners=s.owners??[s.folderId?folderFocusKey(s.folderId):s.taskId],scopes=owners.map(ancestors);
  for(const id of scopes[0]??[])if(scopes.every(p=>p.has(id)))usage.set(id,(usage.get(id)??0)+s.b-s.a);
 }
 return usage;
}
export function startOwner(value:string):Target {
 const folderId=folderIdFromKey(value);
 return folderId?{taskId:"free",folderId}:{taskId:value};
}
