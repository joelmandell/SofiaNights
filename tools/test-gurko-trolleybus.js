'use strict';
// Line 9 waits on the diagonal while Gurko traffic has a green light.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1315643035'&&e.direction==='forward');
const next=e.b.out.find(e=>e.sourceWayId==='69975256');
const routes=Drivers.__busRoutes();
const out=routes.find(r=>r.id==='9:shape:e9pyb8');
const back=routes.find(r=>r.id==='9:shape:1ar9uic').returnPath;
for(const r of [out,back]){
 const event=Drivers.__busJunctionEvents(r).find(a=>a.node.x===e.b.x&&a.node.y===e.b.y);
 assert(event.sig&&event.dx>0&&event.dy<0);
 const line=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
 for(const kind of ['semi','van','sedan','police','hatch','taxi']){
  const off=g.laneOffset(e,0,kind).off,after=g.laneOffset(next,0,kind).off;
  for(let i=-65;i<=95;i++){
   const p=i<0?Drivers.place({kind,e,next,s:e.len+i*.01,off,lane:0}):
    Drivers.place({kind,e:next,s:i*.01,prev:e,prevOff:off,off:after,lane:0});
   for(const gap of [0,.05,.15,.3]){
    const q=Drivers.placeBus({r,kind:r.kind,s:line-gap});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.02),kind+' against '+r.id+' at '+i);
   }
  }
 }
}
`)(require('node:assert/strict'));
