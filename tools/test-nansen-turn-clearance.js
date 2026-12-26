'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672412400');
const next=e.b.out.find(q=>q.sourceWayId==='15384917');
const through=e.b.out.find(q=>q.sourceWayId==='1067288083');
assert(through);
for(const kind of ['semi','van','hatch']){
 const body=VehicleGeometry.size(kind).l;
 assert(g.entryStopLine(e,through,body)>=g.entryStopLine(e,next,body));
}
const waiting=[];
for(const r of Drivers.__busRoutes().flatMap(r=>[r,r.returnPath].filter(Boolean))){
 const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y&&q.dx<-.8);
 if(!event)continue;
 let last=null;
 for(let i=-260;i<=75;i++){
   const p=Drivers.placeBus({r,kind:r.kind,dir:1,bay:0,s:event.s+.01*i});
   assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' off road at '+i);
   if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.016,r.id+' jumped at '+i);
   last=p;
 }
 const s=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,dir:1,bay:0,s});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id);
 waiting.push({id:r.id,kind:r.kind,p});
}
assert(waiting.some(w=>w.id==='9:shape:1ar9uic'));
assert(waiting.some(w=>w.id==='5:shape:1b4r1dw:network-return'));
let checks=0;
for(const kind of ['semi','sedan','police','hatch','taxi','van']){
 for(let lane=0;lane<e.lanes;lane++){
  const off=g.laneOffset(e,lane,kind).off,exit=g.laneOffset(next,lane,kind);
  for(let i=-120;i<=65;i++){
   const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane,off}:
     {kind,e:next,prev:e,prevOff:off,lane:exit.idx,off:exit.off,s:i*.01});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+" "+lane+" "+i);
   for(const w of waiting){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.02),
      w.id+' against '+kind+' lane '+lane+' step '+i);
    checks++;
   }
  }
 }
}
console.log('Nansen trolleybus turn clearance',checks);
`)(assert);
