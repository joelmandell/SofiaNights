'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='953073758'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='953074961');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8');
const cars=[];
for(const kind of ['semi','van','police','taxi','sedan','hatch']){
 const off=g.laneOffset(e,0,kind).off;
 for(let i=100;i<=380;i++)cars.push([kind,Drivers.place({kind,e,next,s:i/100,lane:0,off})]);
}
for(const bay of [0,.5,1]){
 let prev;
 for(let i=11600;i<=12100;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:i/100,dir:1,bay});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road at '+i);
  if(prev)assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.013,'jump at '+i);
  prev=p;
  for(const [kind,q] of cars)if(Math.abs(p.y-q.y)<.85)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.005),kind+' against line 9 at '+i+' bay '+bay);
 }
}
`)(require('node:assert/strict'));
