'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='670304475'&&e.direction==='forward');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8').returnPath;
assert(r);
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.a.x&&q.node.y===e.a.y&&q.dy>.98);
assert(ev?.sig);
const coach=Drivers.placeBus({r,kind:'trolleybus',s:ev.s-ev.setback-VehicleGeometry.size('trolleybus').l,bay:0});
const w=g.edges.find(a=>a.sourceWayId==='672141058'),south=w.b.out.find(a=>a.sourceWayId==='671934347');
const kinds=['semi','van','police','taxi','sedan','hatch'];
const route=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic');
for(const kind of kinds){
 const d=g.entryStopLine(w,south,VehicleGeometry.size(kind).l);
 const waiting=Drivers.place({kind,e:w,next:south,lane:0,s:w.len-d,off:g.laneOffset(w,0,kind).off});
 for(let i=2450;i<=2600;i++){
  const p=Drivers.placeBus({r:route,kind:'trolleybus',s:i*.01,bay:0});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,'trolleybus',p,.01),kind+' blocked trolleybus 9 at '+i);
 }
}
for(const prev of e.a.incoming.filter(a=>a!==e.twin))
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 const off=g.laneOffset(e,lane,kind).off,prevOff=g.laneOffset(prev,lane,kind).off;
 for(let i=0;i<e.len*100;i++){
  const p=Drivers.place({kind,e,prev,lane,off,prevOff,s:i*.01});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' offroad at '+i);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'trolleybus',coach,.01),prev.sourceWayId+kind+' clipped trolleybus 9 at '+i);
 }
}
`)(require('node:assert/strict'));
