'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='672141058'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='671934347');
const r=Drivers.__busRoutes().find(q=>q.id==='9:shape:1ar9uic').returnPath;
const entry=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
const light=entry.splitLight;
assert(light&&light.splitEntry);
const line=entry.s-entry.setback-VehicleGeometry.size(r.kind).l;
assert(Math.abs(light.s-light.setback-(entry.s-entry.setback))<1e-6);
const buses=[];
for(let i=0;i<=40;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:line-i*.01,dir:1,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  buses.push(p);
}
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
  const off=g.laneOffset(e,0,kind).off,l=g.laneOffset(next,0,kind);
  for(let i=-100;i<=100;i++){
    const s=i*.01;
    const c=s<0?{kind,e,next,lane:0,off,s:e.len+s}:
      {kind,e:next,prev:e,lane:l.idx,off:l.off,prevOff:off,s};
    const p=Drivers.place(c);
    assert(!buses.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.025)),
      kind+' crosses line 9 queue at '+s);
  }
}
`)(require('node:assert/strict'));
