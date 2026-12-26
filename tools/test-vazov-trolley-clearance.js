'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='503016691');
const next=e.b.out.find(q=>q.sourceWayId==='1315643034');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
const event=Drivers.__busJunctionEvents(r).find(t=>t.node===e.b);
const line=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
const waiting=Drivers.placeBus({r,kind:r.kind,s:line,dir:1,bay:0});
const sweep=Array.from({length:301},(_,i)=>Drivers.placeBus({r,kind:r.kind,s:74+i*.01,dir:1,bay:0}));
for(const kind of ['hatch','taxi','police','van','sedan','semi'])for(let lane=0;lane<e.lanes;lane++){
 const off=g.laneOffset(e,lane,kind).off;
 const s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 for(let i=-100;i<=100;i++){
   const car=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane,off}:
     {kind,e:next,prev:e,prevOff:off,lane,s:i*.01,off:g.laneOffset(next,lane,kind).off});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,waiting,.015),kind+' clips waiting trolley at '+i);
 }
 const p=Drivers.place({kind,e,next,s,lane,off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.015),kind+' lane '+lane);
}
`)(require('node:assert/strict'));
