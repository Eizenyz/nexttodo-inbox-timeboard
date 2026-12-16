import { DAY, bjDay, midnight, view, focusOwnerKey, folderIdFromKey, type Round } from "./focus";

// 'source' is an optional in-memory namespace, never a new v1 storage field.
// Both the active head and the archive of ONE plugin have the SAME source.
export type LedgerRound = Round & { source?: string };
export type Interval = {
  a: number; b: number; taskId: string; id: string; source: string; part: number;
  folderId?: string; owners?: string[];
  cutBefore: boolean; cutAfter: boolean; running: boolean;
  overlap: boolean; conflict: boolean; identityConflict: boolean;
};
export type DayStat = {
  day: string; spans: Interval[]; ms: number; tasks: Map<string, number>;
  assignedMs: number; freeMs: number; conflictMs: number; overlapMs: number;
  full: number; rawFull: number; hasConflict: boolean; duplicateConflictIds: string[];
};
type Candidate = {
  spans: number[]; ownerKey: string; running: boolean; closed: boolean; completed?: number;
};
type Identity = {
  source: string; id: string; candidates: Map<string,Candidate>;
  overlapped: boolean;
};
type Run = { a: number; b: number; owner: Identity; ownerKey: string; part: number; running: boolean };
type Edge = { time: number; begin: boolean; run: Run };

function group(records: readonly LedgerRound[], now: number) {
  const table = new Map<string,Identity>();
  for (const record of records) {
    const { id, stage, source = "" } = record;
    const ownerKey=focusOwnerKey(record);
    const key = JSON.stringify([source, id]);
    let owner = table.get(key);
    if (!owner) {
      owner = { id, source, candidates: new Map(), overlapped:false };
      table.set(key, owner);
    }
    // Compare timing facts, not transient revisions or the length of a break.
    // view() projects a finished but not yet archived head to its actual end.
    const { spans, atLimit, limit, mode } = view(record, now);
    const signature = JSON.stringify([ownerKey, stage?.key, stage?.day, stage?.from, stage?.to, limit, spans]);
    const candidate: Candidate = {
      spans, ownerKey, running: mode === "running", closed: record.closed,
      completed: atLimit ? spans.at(-1) : undefined
    };
    const prev = owner.candidates.get(signature);
    // Prefer the closed copy, then one no longer ticking, never last writer.
    if (!prev || (!prev.closed && (candidate.closed || (prev.running && !candidate.running)))) {
      owner.candidates.set(signature, candidate);
    }
  }
  return table.values();
}

function addCount(counts: Map<string,number>, key: string, delta: number) {
  const total = (counts.get(key) ?? 0) + delta;
  if (total) counts.set(key, total); else counts.delete(key);
}

// All inputs are validated v1 records. Time is integral epoch ms, split into
// fixed UTC+08 [midnight, next midnight) buckets; a completion is an instant.
// Provide all histories which might overlap any part of a reported completion,
// including sessions ending before the requested window when a round is paused.
export function activeSpans(records: readonly LedgerRound[], now: number, cursor = bjDay(now), dayCount = 7, verified?:(day:string,task:string)=>void) {
  if (!Number.isSafeInteger(dayCount) || dayCount < 1 || dayCount > 3660) throw RangeError("Invalid ledger window");
  const last = midnight(cursor) + DAY;
  if (!Number.isSafeInteger(now) || !Number.isFinite(last) || bjDay(last - DAY) !== cursor) throw RangeError("Invalid ledger date");
  const first = last - dayCount * DAY;
  const stats = Array.from({length:dayCount}, (_, i):DayStat => ({
    day: bjDay(first + i*DAY), spans: [], ms: 0, tasks: new Map(),
    assignedMs: 0, freeMs: 0, conflictMs: 0, overlapMs: 0,
    full: 0, rawFull: 0, hasConflict: false, duplicateConflictIds: []
  }));
  const bucket = (at:number) => Math.floor((at - first) / DAY);
  const owners = Array.from(group(records, now));
  const duplicates = stats.map(() => new Set<string>());
  const duplicateConflictIds: string[] = [], unplacedFullIds: string[] = [];
  const label = (o: Identity) => o.source ? o.source + ":" + o.id : o.id;
  const edges: Edge[] = [];
  const crossing = new Set<number>();
  for (const owner of owners) {
    const divergent = owner.candidates.size > 1;
    if (divergent) duplicateConflictIds.push(label(owner));
    for (const { spans, ownerKey, running, completed } of owner.candidates.values()) {
      if (divergent && completed !== undefined) duplicates[bucket(completed)]?.add(label(owner));
      for (let i = 0; i < spans.length; i += 2) {
        const a = spans[i], b = spans[i+1];
        if (divergent) duplicates[bucket(a)]?.add(label(owner));
        if (b <= a) continue;
        const run = { a, b, owner, ownerKey, part:i/2, running:running && i + 2 === spans.length };
        edges.push({time:a,begin:true,run}, {time:b,begin:false,run});
        // A stopwatch can span many days. Visit only boundaries in our view.
        // Overlap splits are NOT day splits.
        const startBoundary=Math.max(0,bucket(a)+1);
        const endBoundary=Math.min(dayCount,bucket(b-1));
        for(let j=startBoundary;j<=endBoundary;j++){
          crossing.add(first+j*DAY);
          if(divergent)duplicates[j]?.add(label(owner));
        }
      }
    }
  }

  const live = new Set<Run>();
  const tasks = new Map<string,number>();
  const identities = new Map<Identity,number>();
  let disputed = 0, ticking = 0;
  // At ties remove ending runs before adding new ones. No positive intersection
  // at a shared endpoint; iteration order never chooses an owner for a dispute.
  edges.sort((a,b) => a.time-b.time || Number(a.begin)-Number(b.begin));
  let prev = first;
  for (const {time,begin,run} of edges) {
    let a = Math.max(first, prev);
    const end = Math.min(last, time);
    while (live.size && a < end) {
      const index = bucket(a), d = stats[index], lower = first + index * DAY;
      const b = Math.min(end, lower + DAY), duration = b - a;
      const solo = live.size === 1 ? live.values().next().value : undefined;
      const conflict = disputed > 0 || tasks.size > 1, overlap = identities.size > 1;
      const who = conflict ? "" : tasks.keys().next().value!;
      const folderId=folderIdFromKey(who);
      const overlappingOwners=tasks.size>1&&!disputed?[...tasks.keys()].sort():undefined;
      d.ms += duration;
      if (overlap) d.overlapMs += duration;
      if (conflict) d.conflictMs += duration;
      else {
        if (who === "free") d.freeMs += duration;
        else d.assignedMs += duration;
        addCount(d.tasks, who, duration);
      }
      // Empty id denotes a composite segment, never a real session/task ID.
      d.spans.push({
        a,b,taskId:folderId?"free":who,...(folderId?{folderId}:{}),
        ...(overlappingOwners?.some(id=>!!folderIdFromKey(id))?{owners:overlappingOwners}:{}),id:solo?.owner.id ?? "",source:solo?.owner.source ?? "",part:solo?.part ?? 0,
        cutBefore:a === lower && crossing.has(a),cutAfter:b === lower + DAY && crossing.has(b),
        running:ticking > 0 && b === now,overlap,conflict,identityConflict:disputed > 0
      });
      a = b;
    }
    prev = time;
    const {owner} = run;
    const delta = begin ? 1 : -1;
    if (begin) {
      if (identities.size && (identities.size > 1 || !identities.has(owner))) {
        // If >=2 are live they already carry the overlap flag.
        if (identities.size === 1) identities.keys().next().value!.overlapped = true;
        owner.overlapped = true;
      }
      live.add(run);
    } else live.delete(run);
    const n = (identities.get(owner) ?? 0) + delta;
    if (n) identities.set(owner,n); else identities.delete(owner);
    addCount(tasks, run.ownerKey, delta);
    if (owner.candidates.size > 1) disputed += delta;
    if (run.running) ticking += delta;
  }

  for (const owner of owners) {
    // A raw completion is one stable identity, not every retrieved row.
    // Do not silently choose a date if variants disagree on completion.
    const finishDays = new Set<number>();
    for (const c of owner.candidates.values()) {
      if (c.completed !== undefined) finishDays.add(bucket(c.completed));
    }
    if (!finishDays.size) continue;
    if (finishDays.size !== 1 || [...owner.candidates.values()].some(c => c.completed === undefined)) {
      unplacedFullIds.push(label(owner));
      continue;
    }
    const d = stats[finishDays.values().next().value!];
    if (d) {
      d.rawFull++;
      if (!owner.overlapped && owner.candidates.size === 1) {
        d.full++;
        if(verified) for(const c of owner.candidates.values())verified(d.day,c.ownerKey);
      }
    }
  }
  stats.forEach((d,i) => {
    d.duplicateConflictIds = [...duplicates[i]].sort();
    d.hasConflict = d.conflictMs > 0 || d.duplicateConflictIds.length > 0;
  });
  return {
    stats, clipped:stats.some(d => d.overlapMs > 0),
    duplicateConflictIds:duplicateConflictIds.sort(), unplacedFullIds:unplacedFullIds.sort()
  };
}

// Keep the old panel signature without maintaining a second attribution policy.
export function days(records: readonly LedgerRound[], now:number, endDay = bjDay(now)) {
  return activeSpans(records,now,endDay).stats;
}
