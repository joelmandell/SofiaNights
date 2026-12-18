'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),paths=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]);
const edge=id=>g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
for(const [approach,id,exit,route] of [
  ['53562667','503016672','1122934854','3:shape:1swk27t']
]){
  const e=edge(id),prev=edge(approach),next=e.b.out.find(q=>q.sourceWayId===exit);
  assert(prev.b===e.a&&next);
  const r=paths.find(q=>q?.id===route);
  const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.a.x&&q.node.y===e.a.y);
  const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0);
  const bus=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,bus.x,bus.y,bus.ang));
  for(const kind of ['sedan','semi','van','police','taxi','hatch']){
    for(let lane=0;lane<e.lanes;lane++){
      const off=g.laneOffset(e,lane,kind).off,prevOff=g.laneOffset(prev,lane,kind).off;
      for(let d=0;d<e.len;d+=.01){
        const p=Drivers.place({prev,prevOff,e,next,kind,lane,off,s:d});
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,bus,.01),
          kind+' in lane '+lane+' clips '+route+' at '+d);
      }
    }
  }
}
`)(require('node:assert/strict'));
