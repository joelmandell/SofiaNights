'use strict';
// Sweep both directions past the one-way feeder, including the offset
// interpolation on either side of the junction.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='940759213');
const cross=arm.b.incoming.filter(e=>e!==arm);
assert.equal(cross.length,2);
const types=['taxi','police','van','semi','hatch','sedan'];
let checked=0;
for(const kind of types)for(const next of arm.b.out){
 if(!g.legalTurn(arm,next,kind))continue;
 const s=arm.len-g.entryStopLine(arm,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e:arm,next,s,lane:0,off:g.laneOffset(arm,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const e of cross)for(const moving of types){
  const out=arm.b.out.find(q=>q.sourceWayId!==e.sourceWayId&&q.sourceWayId!=='19851266');
  if(!g.legalTurn(e,out,moving))continue;
  const off=g.laneOffset(e,0,moving).off;
  for(let i=-35;i<=35;i++){
   const pose=i<0?{e,next:out,s:e.len+i/100,off}:
    {e:out,prev:e,prevOff:off,s:i/100,off:g.laneOffset(out,0,moving).off};
   const q=Drivers.place({...pose,kind:moving,lane:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),moving+' at '+i+' clipped '+kind);
   checked++;
  }
 }
}
// Reverse the priority. A right turn from the feeder sweeps back
// toward the nose of an eastbound vehicle waiting on the short link.
const east=cross.find(e=>e.sourceWayId==='1224868379');
const exit=arm.b.out.find(e=>e.sourceWayId==='1224868380');
for(const kind of types){
 if(!g.legalTurn(east,exit,kind))continue;
 const s=east.len-g.entryStopLine(east,exit,VehicleGeometry.size(kind).l);
 assert(s>0);
 const p=Drivers.place({kind,e:east,next:exit,s,lane:0,off:g.laneOffset(east,0,kind).off});
 for(const moving of types){
  if(!g.legalTurn(arm,exit,moving))continue;
  const off=g.laneOffset(arm,0,moving).off;
  for(let i=-45;i<=35;i++){
   const pose=i<0?{e:arm,next:exit,s:arm.len+i/100,off}:
    {e:exit,prev:arm,prevOff:off,s:i/100,off:g.laneOffset(exit,0,moving).off};
   const q=Drivers.place({...pose,kind:moving,lane:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),moving+' turning at '+i+' clipped '+kind);
   checked++;
  }
 }
}
assert(checked>10650);
console.log('Feeder cross traffic clearance',checked);
`)(assert);
