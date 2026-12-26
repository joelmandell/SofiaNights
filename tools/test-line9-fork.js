'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='953080942'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='661793090');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
const prev=e.a.incoming.find(a=>a.sourceWayId==="260618020"),cars=[];
for(const kind of ['semi','van','police','taxi','sedan','hatch']){
 const off=g.laneOffset(e,0,kind).off;
 for(let i=0;i<=130;i++)cars.push([kind,Drivers.place({kind,e,next,prev,prevOff:g.laneOffset(prev,0,kind).off,s:i/100,lane:0,off})]);
}
for(const bay of [0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1]){
 let last;
 for(let i=5750;i<=5940;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:i/100,dir:1,bay});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),'off road at '+i);
  if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.013,'jump at '+i);
  last=p;
  for(const [kind,q] of cars)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.005),kind+' against line 9 at '+i+' bay '+bay);
 }
}
`)(require('node:assert/strict'));
