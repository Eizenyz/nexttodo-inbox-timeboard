import {DAY,midnight} from "./focus";
import type {Block} from "./analysis24";
export const snapshotKey=(day:string)=>"flow24:plan:"+day;
export async function savedPlan(day:string):Promise<Block[]|undefined>{
  const raw=await nt.storage.get(snapshotKey(day)),t=midnight(day);
  if(raw==null)return;
  if(!Array.isArray(raw)||!raw.every((b):b is Block=>!!b&&typeof b==="object"&&!Array.isArray(b)&&
    "taskId" in b&&typeof b.taskId==="string"&&"a" in b&&typeof b.a==="number"&&"b" in b&&typeof b.b==="number"&&
    Number.isSafeInteger(b.a)&&Number.isSafeInteger(b.b)&&t<=b.a&&b.a<b.b&&b.b<=t+DAY))throw Error("Invalid snapshot");
  return raw;
}
