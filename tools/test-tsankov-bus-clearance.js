'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='603512964'&&e.direction==='reverse');
const next=e.b.out.find(e=>e.sourceWayId==='603512959');
const r=Drivers.__busRoutes().find(r=>r.id==='204:shape:g3iy6e');
const bus=Array.from({length:401},(_,i)=>Drivers.placeBus({r,kind:r.kind,s:40+i*.01}));
assert.equal(e.lanes,2);
for(const kind of ['semi','van','sedan','police','taxi','hatch'])for(let lane=0;lane<e.lanes;lane++){
 const {off}=g.laneOffset(e,lane,kind),body=VehicleGeometry.size(kind).l;
 const line=g.entryStopLine(e,next,body);
 assert(line<e.len);
 const p=Drivers.place({kind,e,next,s:e.len-line,lane,off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of bus)
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.025),kind+' lane '+lane);
}
`)(require('node:assert/strict'));
