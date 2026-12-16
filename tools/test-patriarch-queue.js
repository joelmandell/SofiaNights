'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
const path=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
const light=Drivers.__busJunctionEvents(path).find(a=>a.node.x===32.06&&a.node.y===67.51);
const line=light.s-VehicleGeometry.size(path.kind).l-Math.max(.045,light.setback||0);
const e=graph.edges.find(e=>e.sourceWayId==='672412404');
assert(light.sig&&light.dy<-.95&&e.b.x===light.node.x);
// Drive up under a red signal and verify the actual waiting pose
// before sweeping through it. Then let the trolleybus take its green.
const b=Drivers.buses.find(b=>b.r.id==='9:shape:1ar9uic');
Drivers.buses.splice(0,Infinity,b);Drivers.fleet.length=0;
Object.assign(b,{r:path,dir:1,bay:0,s:line-.3,wait:0,retired:false,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const red=Array.from({length:16},(_,i)=>i).find(i=>[0,3].every(d=>Drivers.phase(light.sig,light.dx,light.dy,i+d).red));
assert(Number.isFinite(red));
const R={g:{vt:red},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<60;i++){
 R.g.vt=red+i*.05;
 Drivers.__tickOfflineBus(.05,R);
}
assert.equal(b.waitReason,'signal');
assert(Math.abs(b.s-line)<1e-6);
let checks=0;
for(const bay of [0,.5,1]){
 const p=Drivers.placeBus({r:path,kind:path.kind,dir:1,bay,s:line});
 assert(VehicleGeometry.roadClear(path.kind,p.x,p.y,p.ang));
 for(const next of e.b.out)for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<e.lanes;lane++){
  if(!graph.legalTurn(e,next,kind))continue;
  const {off}=graph.laneOffset(e,lane,kind),out=graph.laneOffset(next,lane,kind);
  for(let i=-100;i<=100;i++){
   const d=i/100;
   if(d>next.len)break;
   const c=d<0?{kind,e,next,s:e.len+d,lane,off}:
     {kind,e:next,s:d,lane:out.idx,off:out.off,prev:e,prevOff:off};
   assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(c),path.kind,p,.025),
     kind+' lane '+lane+' into '+next.id+' touches line 9 at '+d);
   checks++;
  }
 }
}
assert(checks>10000);
for(let i=60;i<380;i++){
 R.g.vt=red+i*.05;
 Drivers.__tickOfflineBus(.05,R);
}
assert(b.s>light.s+.5,'line 9 failed to depart');
console.log('Patriarch Evtimiy westbound sweep',checks);
`)(assert);
