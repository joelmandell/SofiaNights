'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
function replay(...args){
 const p=spawnSync(process.execPath,[path.join(__dirname,'replay-traffic.js'),args.includes('--rush-hour')?'20':'3','42','--calendar','--summary',...args],{encoding:'utf8'});
 assert.equal(p.status,0,p.stderr);
 const lines=p.stdout.split('\n');
 const motion=lines.filter(s=>s.startsWith('MOTION ')).map(s=>JSON.parse(s.slice(7)));
 return {...JSON.parse(lines.find(s=>s.startsWith('METRICS ')).slice(8)),motion};
}
for(const flag of ['--dense-window=2,2','--dense-window=1,4','--dense-window=-1,2','--dense-window=2,1']){
 assert.throws(()=>replay(flag),/Use one --dense-window/);
}
assert.throws(()=>replay('--dense-window=0,1','--dense-window=2,3'),/Use one --dense-window/);
for(const id of ['','-1','00','01','9007199254740992']){
 assert.throws(()=>replay('--watch-car='+id),/Use --watch-car=nonnegative-integer/);
}
const base=replay(),dense=replay('--dense-window=1,2','--watch-car=0');
const city=replay('--dense-city'),rush=replay('--dense-city','--rush-hour');
assert.equal(base.city.rushHour,false);
assert.equal(rush.city.rushHour,true);
assert(rush.cars.peak>100,'weekday peak fleet was not dispatched');
assert.equal(base.city.fixture,'starter');
assert.equal(city.city.fixture,'dense');
assert.equal(city.city.buildings,80);
assert(city.city.buildings>base.city.buildings);
assert.equal(city.snapshots,base.snapshots);
assert.equal(rush.snapshots,21);
assert.equal(base.snapshots,4);
assert(base.motion.every(m=>m.pairs===0));
for(const kind of ['sedan','semi','bus','trolleybus','tram']){
 const m=dense.motion.find(m=>m.kind===kind);
 assert(m.pairs>0&&m.maxTiles>0);
 assert(m.translation.id&&m.translation.time>1&&m.translation.time<=2);
 assert(m.maxRadians>=0&&m.maxRadians<=Math.PI);
 assert(m.translationFlags<=m.pairs&&m.yawFlags<=m.pairs);
}
assert.equal(dense.snapshots,23);
assert.deepEqual(dense.denseWindow,{start:1,end:2});
assert.equal(dense.sampleSteps,20);
assert.deepEqual(dense.throughput,base.throughput);
assert.deepEqual(dense.waitingSeconds,base.waitingSeconds);
assert.deepEqual(dense.recovery,base.recovery);
console.log('Dense traffic sampling preserves the simulation and counts shared boundaries once');
// TM56 changes direction at the map edge at 8.70 s after allowing for the
// opposing TM22 on the shared taper. The physical
// carriage keeps its orientation even as the leading cab changes.
const edge=spawnSync(process.execPath,[path.join(__dirname,'replay-traffic.js'),'15','42','--calendar','--summary','--dense-window=7,9','--watch-car=4'],{encoding:'utf8'});
assert.equal(edge.status,0,edge.stderr);
const rail=JSON.parse(edge.stdout.split('\n').find(s=>s.startsWith('MOTION {"kind":"tram"')).slice(7));
assert(rail.cabChanges>0);
assert.equal(rail.yawFlags,0);
const claims=edge.stderr.trim().split('\n').map(line=>JSON.parse(line));
const changed=claims.findIndex(row=>row.entryOwner==='car:92');
assert(changed>0);
assert.equal(claims[changed-1].entryOwner,null);
assert.equal(claims[changed].reason,claims[changed-1].reason);
assert.equal(claims[changed].exitOwner,null);
assert.equal(claims[changed+1].entryOwner,null);
