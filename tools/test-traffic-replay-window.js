'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
function replay(...args){
 const p=spawnSync(process.execPath,[path.join(__dirname,'replay-traffic.js'),'3','42','--calendar','--summary',...args],{encoding:'utf8'});
 assert.equal(p.status,0,p.stderr);
 return JSON.parse(p.stdout.split('\n').find(s=>s.startsWith('METRICS ')).slice(8));
}
for(const flag of ['--dense-window=2,2','--dense-window=1,4','--dense-window=-1,2','--dense-window=2,1']){
 assert.throws(()=>replay(flag),/Use one --dense-window/);
}
assert.throws(()=>replay('--dense-window=0,1','--dense-window=2,3'),/Use one --dense-window/);
const base=replay(),dense=replay('--dense-window=1,2');
assert.equal(base.snapshots,4);
assert.equal(dense.snapshots,23);
assert.deepEqual(dense.denseWindow,{start:1,end:2});
assert.equal(dense.sampleSteps,20);
assert.deepEqual(dense.throughput,base.throughput);
assert.deepEqual(dense.waitingSeconds,base.waitingSeconds);
assert.deepEqual(dense.recovery,base.recovery);
console.log('Dense traffic sampling preserves the simulation and counts shared boundaries once');
