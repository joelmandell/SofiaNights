'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),a=g.edges.find(e=>e.sourceWayId==='53562668'&&e.direction==='forward');
const b=a.b.out.find(e=>e.sourceWayId==='503016672');
assert.equal(a.lanes,3);
const kinds=['semi','van','hatch','sedan','police','taxi'];
for(let lane=0;lane<a.lanes;lane++)for(const kind of kinds){
 const before=g.laneOffset(a,lane,kind),after=g.laneOffset(b,lane,kind);
 const pose=d=>Drivers.place(d<0?
  {kind,e:a,next:b,lane,off:before.off,s:a.len+d}:
  {kind,e:b,prev:a,prevOff:before.off,lane:after.idx,off:after.off,s:d});
 let last=pose(-.51);
 for(let i=-100;i<=100;i++){
  const p=pose(i*.005);
  assert((p.x-last.x)*a.dx+(p.y-last.y)*a.dy>0,kind+' reversed on lane '+lane+' at '+i);
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road');
  last=p;
  if(kind==='semi'&&lane===0){
   const follower=pose(i*.005-.83);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,kind,follower,.01),'rear collision at '+i);
  }
 }
}
`)(require('node:assert/strict'));
