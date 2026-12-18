'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
for(const [way,exit,id,back,kind] of [
 [690327060,111639651,'6:shape:qhsoos',true,'van'],
 [111639651,1125888513,'1:shape:pun1sw',false,'police'],
]){
 const e=g.edges.find(e=>e.sourceWayId===String(way)&&e.b.out.some(q=>q.sourceWayId===String(exit))&&e.direction==='forward'),next=e.b.out.find(q=>q.sourceWayId===String(exit));
 const path=Drivers.__busRoutes().find(r=>r.id===id),r=back?path.returnPath:path;
 const event=Drivers.__busJunctionEvents(r).find(t=>t.node.x===e.b.x&&t.node.y===e.b.y);
 for(const gap of [.28,.38,.48,.58,.68,.78,.88]){
  const b={r,kind:r.kind,id:r.id,s:event.s-.84,dir:1,v:.56,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
  const c={id:'car:0',seed:42,e,next,s:e.len-gap,kind,lane:0,off:g.laneOffset(e,0,kind).off,
   chosen:true,routeEdges:[next],speed:.65,v:.65,distance:0,stuck:0,junctions:new Set()};
  Drivers.buses.splice(0,Infinity,b);Drivers.fleet.splice(0,Infinity,c);
  Drivers.__indexVehicles();

  for(let i=0;i<130;i++){
   R.g.vt+=.05;Drivers.update(.05,R);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),r.kind,Drivers.placeBus(b),.005),id+' at '+gap+' step '+i);
  }
  assert(c.distance>3&&b.distance>2,id+' queue failed to clear');
  Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
 }
}
`)(require('node:assert/strict'));
