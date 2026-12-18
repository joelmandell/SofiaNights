'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prefix,code}=require('./traffic-fixture-harness');
const ui=fs.readFileSync(require.resolve('../game/js/ui.js'),'utf8');
const helper=ui.match(/function arrivalCoverage\(result\)\s*\{[\s\S]*?\n\}/)[0];
const coverage=new Function(helper+';return arrivalCoverage;')();
assert.equal(coverage(null),null);
assert.deepEqual(coverage({eta:[]}),{available:0,live:0,total:0});
const eta=[{live:true,seconds:0},{seconds:16},{stale:true,seconds:10},{uncertain:true,seconds:2},
  {seconds:NaN},{seconds:null},{seconds:-1}].map(Object.freeze);
assert.deepEqual(coverage({eta}),{available:2,live:1,total:7});
new Function('assert',prefix+code+`
Drivers.update(.001,null);
SofiaPerf.reset();
Drivers.update(0,null);
assert.equal(SofiaPerf.report().trafficStepMs.samples,0);
Drivers.update(.12,null);
const timing=SofiaPerf.report().trafficStepMs;
assert.equal(timing.samples,3);
assert(timing.p50>=0&&timing.p95>=timing.p50);
for(let i=1;i<=240;i++)SofiaPerf.recordTrafficStep(i);
assert.deepEqual(SofiaPerf.report().trafficStepMs,{samples:240,p50:120,p95:228,max:240,mean:120.5});
SofiaPerf.reset();
assert.equal(SofiaPerf.report().trafficStepMs.p95,null);
`)(assert);
console.log('Nearby arrival coverage and bounded road substep timing passed');

// An empty observation map needs no provisional index. When observations
// exist, the clearance callback still needs the freshly published poses.
const marker='const publish=rows=>{';
assert(code.includes(marker));
new Function('assert',prefix+code.replace(marker,marker+'publications++;')+`
let publications=0;
SofiaLive.tracks=new Map();
Drivers.update(.05,null);
const nearby=()=>Drivers.fleet.map(c=>{
 const p=Drivers.place(c);
 return Drivers.nearbyVehicles(p.x,p.y,.1,!!p.underground).some(q=>q.actor===c);
});
publications=0;
Drivers.refreshVehicleIndex();
assert.equal(publications,1);
assert(nearby().every(Boolean));
SofiaLive.tracks.set('pending',{pending:true});
publications=0;
Drivers.refreshVehicleIndex();
assert.equal(publications,2);
assert(nearby().every(Boolean));
`)(assert);
