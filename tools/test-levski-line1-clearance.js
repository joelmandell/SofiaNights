'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:524238720:segment:0:reverse');
const next=e.b.out.find(e=>e.sourceWayId==='1510873262');
const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:5rnulw');
assert(r.len>=64);
for(const kind of ['semi','van','sedan','hatch','taxi','police']){
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 assert(s>0);
 const car=Drivers.place({kind,e,next,s,lane:0,off:g.laneOffset(e,0,kind).off});
 // Sweep the complete turn around the contact observed at route distance 61.85.
 for(let k=6100;k<=6400;k++){
  const p=Drivers.placeBus({r,kind:r.kind,s:k/100,dir:1,bay:0});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,p,.01),
    'Line 1 clips waiting '+kind+' at '+k/100);
 }
}
`)(require('node:assert/strict'));
