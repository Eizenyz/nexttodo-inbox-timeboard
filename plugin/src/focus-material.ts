// Private task annotations: this module has no timer, task write, CSV, or network dependency.
export const MATERIAL_MAX = 280;
export const MATERIAL_PREFIX = "focus:material:v1:";
export const MATERIAL_TASK_REVISIONS = 64;
export const MATERIAL_TOTAL_REVISIONS = 240;
const ID = /^[A-Za-z0-9_-]{1,90}$/;
const UNSAFE = /[\x00-\x1F\x7F-\x9F\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;

export type MaterialRow={v:1;id:string;taskId:string;parent:string|null;text:string};
export type MaterialStore={keys:()=>Promise<string[]>;get:(key:string)=>Promise<unknown>;set:(key:string,row:MaterialRow)=>Promise<void>};
export type MaterialDeps={storage:MaterialStore;canAccessTask:(id:string)=>boolean|Promise<boolean>;id:()=>string};
type Problem="invisible"|"unavailable"|"conflict"|"capacity";
export type MaterialRead={status:"ready";row:MaterialRow|undefined;revisions:number;room:boolean;clearRoom:boolean}|{status:Problem};
export type MaterialWrite={status:"saved"|"unchanged";value:Extract<MaterialRead,{status:"ready"}>}|
 {status:"unknown";receipt:MaterialRow}|{status:Problem|"stale"|"invalid"};

export const validMaterialTask=(id:unknown):id is string=>typeof id==="string"&&id!=="free"&&ID.test(id);
export function normalizeMaterial(text:unknown):string|undefined {
  if(typeof text!=="string"||text.length>MATERIAL_MAX||UNSAFE.test(text))return;
  return text.trim();
}
export function materialWebUrl(text:string):string|undefined {
  // Do not interpret a path, an arbitrary URI, or inline prose as a link.
  if(normalizeMaterial(text)!==text||!/^https?:\/\/[^/?#]/i.test(text)||/[\s\\\p{Cf}]/u.test(text))return;
  try {
    const url=new URL(text);
    if((url.protocol==="http:"||url.protocol==="https:")&&url.hostname&&!url.username&&!url.password&&
      !text.slice(text.indexOf("//")+2).split(/[/?#]/,1)[0].includes("@"))return url.href;
  } catch { /* not an absolute HTTP(S) address */ }
}
const scope=(taskId:string)=>MATERIAL_PREFIX+taskId+":";
const keyOf=(row:MaterialRow)=>scope(row.taskId)+row.id;
function decode(key:string,value:unknown,taskId:string):MaterialRow|undefined {
  if(!value||typeof value!=="object"||Array.isArray(value))return;
  const row=value as MaterialRow;
  if(Object.keys(row).sort().join("|")!=="id|parent|taskId|text|v"||row.v!==1||row.taskId!==taskId||
    typeof row.id!=="string"||!ID.test(row.id)||keyOf(row)!==key||
    !(row.parent===null||typeof row.parent==="string"&&ID.test(row.parent)&&row.parent!==row.id)||
    typeof row.text!=="string"||normalizeMaterial(row.text)!==row.text)return;
  return row;
}
async function canRead(taskId:string,deps:MaterialDeps) {
  return validMaterialTask(taskId)&&await deps.canAccessTask(taskId)===true;
}
export async function readTaskMaterial(taskId:string,deps:MaterialDeps):Promise<MaterialRead> {
  try {
    if(!await canRead(taskId,deps))return {status:"invisible"};
    const all=new Set((await deps.storage.keys()).filter(key=>key.startsWith(MATERIAL_PREFIX)));
    const keys=[...all].filter(key=>key.startsWith(scope(taskId)));
    // An over-limit snapshot may contain newer writes outside the bounded scan;
    // do not report a guessed last value or write on top of it.
    if(keys.length>MATERIAL_TASK_REVISIONS+1)return {status:"capacity"};
    const map=new Map<string,MaterialRow>();const parents=new Set<string>();
    for(let i=0;i<keys.length;i+=12){
      const batch=await Promise.all(keys.slice(i,i+12).map(async key=>decode(key,await deps.storage.get(key),taskId)));
      for(const row of batch){
        if(!row)return {status:"unavailable"};
        map.set(row.id,row);
        if(row.parent)parents.add(row.parent);
      }
    }
    let row:MaterialRow|undefined;
    if(map.size){
      const leaves=[...map.values()].filter(row=>!parents.has(row.id));
      if(leaves.length!==1)return {status:"conflict"};
      row=leaves[0];
      const visited=new Set<string>();
      let node:MaterialRow|undefined=row;
      while(node){
        if(visited.has(node.id))return {status:"conflict"};
        visited.add(node.id);
        if(!node.parent)break;
        node=map.get(node.parent);
        // A concurrent device may see a child before its parent.
        if(!node)return {status:"unavailable"};
      }
      if(visited.size!==map.size)return {status:"conflict"};
    }
    const clearRoom=keys.length<MATERIAL_TASK_REVISIONS&&all.size<MATERIAL_TOTAL_REVISIONS;
    return {status:"ready",row,revisions:keys.length,clearRoom,
      room:keys.length<MATERIAL_TASK_REVISIONS-1&&all.size<MATERIAL_TOTAL_REVISIONS-1};
  } catch { return {status:"unavailable"} }
}
const equivalent=(a:MaterialRow|undefined,b:MaterialRow)=>a?.id===b.id&&a.parent===b.parent&&a.taskId===b.taskId&&a.text===b.text;
export const confirmsMaterial=(state:MaterialRead,receipt:MaterialRow)=>state.status==="ready"&&equivalent(state.row,receipt);
const inFlight=new Set<string>();
export async function saveTaskMaterial(req:{taskId:string;text:string;expectedRevision:string|null},deps:MaterialDeps):Promise<MaterialWrite> {
  const {taskId,expectedRevision}=req,text=normalizeMaterial(req.text);
  if(!validMaterialTask(taskId)||text===undefined||!(expectedRevision===null||typeof expectedRevision==="string"&&ID.test(expectedRevision)))
    return {status:"invalid"};
  if(inFlight.has(taskId))return {status:"stale"};
  inFlight.add(taskId);
  try {
    const current=await readTaskMaterial(taskId,deps);
    if(current.status!=="ready")return current;
    if((current.row?.id??null)!==expectedRevision)return {status:"stale"};
    if((current.row?.text??"")===text)return {status:"unchanged",value:current};
    if(text?!current.room:!current.clearRoom)return {status:"capacity"};
    const id=deps.id();
    if(typeof id!=="string"||!ID.test(id)||id===expectedRevision)return {status:"invalid"};
    const row:MaterialRow={v:1,id,taskId,parent:expectedRevision,text};
    const key=keyOf(row);
    if(await deps.storage.get(key)!=null)return {status:"stale"};
    // Verify the unique task + its known version immediately before the only
    // write. Cross-device writes are append-only so a race is not overwritten.
    const fresh=await readTaskMaterial(taskId,deps);
    if(fresh.status!=="ready")return fresh;
    if((fresh.row?.id??null)!==expectedRevision)return {status:"stale"};
    if(text?!fresh.room:!fresh.clearRoom)return {status:"capacity"};
    try { await deps.storage.set(key,row) } catch { /* may already be committed */ }
    const after=await readTaskMaterial(taskId,deps);
    if(confirmsMaterial(after,row)&&after.status==="ready")return {status:"saved",value:after};
    return {status:"unknown",receipt:row};
  } catch { return {status:"unavailable"} }
  finally { inFlight.delete(taskId) }
}
