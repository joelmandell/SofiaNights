'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const r=Drivers.__busRoutes().find(r=>r.id==='72:shape:1m2g6f7');
const buses=Array.from({length:101},(_,i)=>
  Drivers.placeBus({r,kind:r.kind,s:r.len-i*.01,dir:1,bay:0}));
function path(id,kind,from){
  const e=g.edges.find(e=>e.sourceWayId===id),prev=e.a.incoming[0];
  const {idx:lane,off}=g.laneOffset(e,from,kind);
  const prevOff=g.laneOffset(prev,from,kind).off;
  return Array.from({length:101},(_,i)=>{
    const p=Drivers.place({e,prev,lane,off,prevOff,kind,s:e.len*i/100});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),id+' off road '+i);
    return p;
  });
}
const outer=path('280653324','semi',0);
for(const kind of ['semi','van','sedan','police','taxi','hatch']){
  for(const from of [0,1]){
    for(const p of path('280653321',kind,from)){
      assert(!outer.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.005)),
        kind+' overlaps outer lane');
      assert(!buses.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.005)),
        kind+' overlaps line 72');
    }
  }
}
`)(require('node:assert/strict'));
