'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),kind='semi';
const e=g.edges.find(e=>e.sourceWayId==='298468525'&&e.direction==='reverse');
const r=Drivers.__busRoutes().find(r=>r.id==='7:shape:1xxims1');
assert.equal(e.lanes,3);
for(let lane=0;lane<e.lanes;lane++){
 const truck={kind,e,lane,off:g.laneOffset(e,lane,kind).off};
 const sweep=Array.from({length:201},(_,i)=>Drivers.place({...truck,s:e.len*i/200}));
 for(const p of sweep)assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),"truck off road in lane "+lane);
 const conflicts=[];
 for(let i=0;i<=420;i++){
  const s=i/100,p=Drivers.placeBus({r,kind:r.kind,s});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road at '+s);
  if(sweep.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.012)))conflicts.push(s);
 }
 assert.equal(conflicts.length,0,'Praga passing conflict from '+conflicts[0]+' to '+conflicts.at(-1));
}
`)(require('node:assert/strict'));
