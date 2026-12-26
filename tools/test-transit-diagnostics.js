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

// Observe poses through production substeps. Diagnostic reads are detached,
// do not advance counters and never include a live ID or location history.
const open=ui.match(/  openDiag\(\) \{([\s\S]*?)\n  \},/)[1];
const translations=fs.readFileSync(require.resolve('../game/js/i18n.js'),'utf8');
new Function('assert',prefix+code+'\n'+translations+'\n'+helper+'\n'+`
const panel={openDiag(){${open}}};
const Sofia3D={walkPose:{x:48,y:48},diag:{}};
const R={networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.05,R);
Drivers.update(.05,R);
const read=()=>Drivers.trafficDiagnostics(R.networkTrams);
const motion=kind=>read().poses.find(row=>row.kind===kind);
for(const kind of ['car','bus','trolleybus'])assert(motion(kind).pairs>0,'missing '+kind);
const record=motion('car'),pairs=record.pairs;
record.pairs=-1;
assert.equal(motion('car').pairs,pairs);
const sample=(x,ang,bodySign=1,dt=.05,id='private-fix')=>{
 R.networkTrams=[{source:'live',id,num:'18',x,y:1,bodySign,dx:Math.cos(ang),dy:Math.sin(ang)}];
 Drivers.update(dt,R);
 return motion('tram');
};
assert.equal(sample(1,Math.PI-.01).pairs,0);
assert.equal(sample(1.02,-Math.PI+.01).yawFlags,0,'short north wrap');
const cab=sample(1.04,.01,-1);
assert.equal(cab.cabChanges,1);
assert.equal(cab.yawFlags,0,'cab switch is not a turn');
const fault=sample(1.2,Math.PI/2,-1);
assert.equal(fault.translationFlags,1);
assert.equal(fault.yawFlags,1);
assert.equal(fault.pairs,3);
assert.equal(sample(2,0,1,.1).pairs,3,'compared a sparse snapshot twice');
assert.equal(sample(3,0).pairs,3,'missing snapshot bridged');
assert.equal(sample(9,0,1,.05,'other').pairs,3,'joined unrelated vehicles');
assert.equal(sample(9,0,1,0,'other').pairs,3,'zero-delta read recorded movement');
assert(!JSON.stringify(read().poses).includes('private-fix'));
const large=Array.from({length:600},(_,i)=>({source:'live',id:'churn-'+i,num:'18',x:2,y:1,dx:1,dy:0}));
R.networkTrams=large;
Drivers.seed(0,R);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
Drivers.update(.05,R);
Drivers.update(.05,R);
assert.equal(motion('tram').pairs,512,'pose sample storage unbounded');
assert.equal(motion('tram').skipped,176);
R.networkTrams=[];
Drivers.update(.05,R);
assert.equal(sample(80,0,1,.05,'churn-1').pairs,512,'reappearance compared with an old pose');
Drivers.seed(0,R);
assert(read().poses.every(r=>!r.pairs&&!r.translationFlags&&!r.yawFlags&&!r.cabChanges&&!r.skipped));

const tram=Trams.__fleet().find(t=>!t.parked&&t.path.stops.length);
assert(tram);
Object.assign(tram,{at:tram.path.stops[0],s:tram.path.stops[0].s,dwell:5});
const boarding={boardingVehicle:tram,boarding:true,state:'walk'};
tram.boarders=[boarding,{...boarding,gone:true},{...boarding,state:'inside'},
 {...boarding,boardingVehicle:null},{...boarding,boarding:false}];
R.networkTrams=Trams.list().filter(t=>t.id===tram.id);
assert.equal(read().tramBoarders,1);
assert.equal(read().tramDwell,1);
const [shown]=R.networkTrams;
const stale=Drivers.trafficDiagnostics([{...shown,source:'stale'}]);
assert.equal(stale.tramBoarders,0);
assert.equal(stale.tramDwell,0);
for(const lang of ['en','bg']){
 LANG=lang;
 let html;
 panel.openDiag.call({modal:m=>{html=m.body;}});
 for(const key of ['diag_motion','diag_motion_thresholds','diag_tram_dwell','diag_bus_recovery','diag_car_recovery','diag_car_routes']){
   assert(STRINGS[lang][key]&&html.includes(STRINGS[lang][key]),lang+' '+key);
 }
 assert(!html.includes('private-fix')&&!html.includes('churn-'));
 assert(html.includes(T('diag_cab_changes',{n:0})));
 assert(html.includes(T('diag_motion_flags',{pairs:0,translation:0,yaw:0,skipped:0})));
}
`)(assert);
console.log('Pose discontinuities, cab changes, bounded retention, tram boarding and localized recovery diagnostics passed');
