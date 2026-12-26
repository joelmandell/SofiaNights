'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),kind='van';
const e=g.edges.find(e=>e.sourceWayId==='287905046'&&e.direction==='forward'&&
  e.b.out.some(q=>q.sourceWayId==='1189701283'));
const next=e.b.out.find(q=>q.sourceWayId==='1189701283');
const r=Drivers.__busRoutes().find(r=>r.id==='8:shape:6hea8u');
const event=Drivers.__busJunctionEvents(r).find(t=>t.node.x===e.b.x&&t.node.y===e.b.y);
for(const gap of [.42,.6,.8,1,1.2])for(const offset of [.56,.6,.65,.7,.75]){
 const R={g:{vt:54},nearPeds:()=>[],networkTrams:[]};
 const b={r,kind:r.kind,id:r.id,s:event.s-gap-offset,dir:1,v:.56,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
 const c={id:'car:0',seed:42,e,next,s:e.len-gap,kind,lane:0,off:g.laneOffset(e,0,kind).off,
  chosen:true,routeEdges:[next],speed:.49,v:.49,distance:0,stuck:0,junctions:new Set()};
 Drivers.buses.splice(0,Infinity,b);Drivers.fleet.splice(0,Infinity,c);
 Drivers.__indexVehicles();
 const contact=()=>VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),r.kind,Drivers.placeBus(b),.005);
 assert(!contact(),'invalid starting separation');
 for(let i=0;i<420;i++){
  R.g.vt+=.05;Drivers.update(.05,R);
  assert(!contact(),'turn contact at '+gap+'/'+offset+' step '+i);
  if(c.distance>gap+1&&b.distance>gap+offset+.5)break;
 }
 assert(c.distance>gap+1&&b.distance>gap+offset+.5,'both must clear Levski');
 Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
}
console.log('Levski line 8 following turn passed');
`)(require('node:assert/strict'));
