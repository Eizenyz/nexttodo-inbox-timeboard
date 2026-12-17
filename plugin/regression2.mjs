import {spawnSync} from 'node:child_process';
const suites=['calendar202','focus-engine','ledger','focus-month','timer-mode','focus-csv','focus-triage','focus-exclusion','focus-backfill','focus-notes','focus-capture-task','focus-note-search','rhythm','studio','analysis24','focus28','focus29','v2','alarm25','focus-folder296','focus-journal297','focus-note-kinds294'];
for(const suite of suites){
 const proc=spawnSync(process.execPath,['--experimental-transform-types',suite+'-checks.mjs'],{stdio:'inherit'});
 if(proc.status!==0){console.error('FAIL',suite);process.exitCode=1}
}





