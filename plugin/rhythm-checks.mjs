import assert from 'node:assert/strict';
import {weeklyRows,focusMix} from './src/rhythm.ts';
for(let lead=0;lead<7;lead++)for(let len=28;len<=31;len++){
 const days=Array.from({length:len},(_,i)=>({day:"day"+i,ms:(i+1)*60000,full:i%2,conflictMs:i*60000,tasks:new Map([[i%2?"a":"b",60000]])}));
 const weeks=weeklyRows(days,lead),mix=focusMix(days);
 assert.equal(weeks.length,Math.ceil((lead+len)/7));
 assert.equal(weeks[0].to,'day'+(6-lead));
 assert.equal(weeks.at(-1).to,'day'+(len-1));
 assert.equal(weeks.reduce((a,w)=>a+w.ms,0),len*(len+1)*30000);
 assert.equal(mix.full,Math.floor(len/2));
 assert.equal(mix.total,mix.items.reduce((sum,row)=>sum+row[1],0)+mix.pending);
}
console.log('PASS 28 month boundaries and totals');
