'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.id==='osm:28107681:segment:0:reverse');
const next=e.b.out.find(q=>q.sourceWayId==='287905046');
assert(next);
const routes=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath])
  .filter(r=>r?.stops?.some(st=>st.nodeId===1509496719));
assert(routes.some(r=>r.id==='6:shape:iq1b63'));
for(const r of routes){
  const at=r.stops.find(st=>st.nodeId===1509496719).s;
  for(let i=-80;i<=80;i++)for(const bay of [0,.5,1]){
    const p=Drivers.placeBus({r,kind:r.kind,s:at+i*.01,dir:1,bay});
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' outside roadway');
    const along=(p.x-e.a.x)*e.dx+(p.y-e.a.y)*e.dy;
    for(const kind of ['van','semi','sedan']){
      const {idx:lane,off}=g.laneOffset(e,0,kind);
      for(const delta of [-.25,0,.25]){
        const car=Drivers.place({kind,e,next,lane,off,s:along+delta,speed:0});
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,p,.005),
          r.id+' overlaps '+kind+' at '+i+' bay '+bay);
      }
    }
  }
}
`)(require('node:assert/strict'));
