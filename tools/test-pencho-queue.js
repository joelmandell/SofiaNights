'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(280653323),next=edge(280653325);
const r=Drivers.__busRoutes().find(r=>r.id==='72:shape:1m2g6f7');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
const bus=Drivers.placeBus({r,kind:r.kind,s:ev.s-ev.setback-VehicleGeometry.size(r.kind).l,dir:1,bay:0});
const kind='semi',lane=0;
const off=g.laneOffset(e,lane,kind).off;
for(let i=-65;i<=35;i++){
 const p=Drivers.place(i<0?{kind,lane,e,next,off,s:e.len+i*.01}:
  {kind,lane,e:next,prev:e,prevOff:off,next:edge(23129354),off:g.laneOffset(next,lane,kind).off,s:i*.01});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,bus,.006),'bus 72 at '+i);
}
`)(require('node:assert/strict'));
