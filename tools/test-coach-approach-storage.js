'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest();
const routes=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]);
for(const [id,out,name,at] of [
  [676835085,676835087,'204:shape:g3iy6e',39.1],
  [15362903,1429173844,'9:shape:1ar9uic:return:9:shape:e9pyb8',94.16]
]){
  const e=g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
  const next=e.b.out.find(q=>q.sourceWayId===String(out));
  const r=routes.find(q=>q?.id===name);
  assert(next&&r,'Missing approach or route '+id);
  const poses=[];
  for(let i=-100;i<=130;i++){
    for(const bay of [0,.5,1]){
      poses.push(Drivers.placeBus({r,kind:r.kind,s:at+i*.01,dir:1,bay}));
    }
  }
  for(const kind of ['semi','van','sedan','police','hatch','taxi']){
    const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    assert(s>0);
    for(let lane=0;lane<e.lanes;lane++){
      const l=g.laneOffset(e,lane,kind);
      const p=Drivers.place({kind,e,next,lane:l.idx,off:l.off,s,speed:0});
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road '+id);
      assert(!poses.some(b=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,b,.015)),
        kind+' in coach sweep '+id+' lane '+lane);
    }
  }
}
`)(require('node:assert/strict'));
