'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({truckRoute,')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='603512964'&&e.direction==='reverse');
const next=e.b.out.find(e=>e.sourceWayId==='603512959');
const exit=next.b.out.find(e=>e.sourceWayId==='603512962');
// The planner must not dispatch a trailer onto this dead end.
assert(!g.truckRoute(next));
for(const [id,s] of [['72:shape:10mx8qj',42.75],['204:shape:g3iy6e',42.25]]){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 for(const kind of ['sedan','van','hatch','taxi','police'])for(const gap of [.25,.45,.65,.85,1.05,1.25,1.45]){
  const b={r,kind:r.kind,id:r.id,s:s-gap,dir:1,v:.53,bay:0,distance:0,stop:1,wait:0,dwell:0,junctions:new Set()};
  const c={id:'car:6',kind,e,next,v:.574,speed:.574,lane:0,off:g.laneOffset(e,0,kind).off,
   goal:{x:exit.b.x,y:exit.b.y},chosen:true,routeEdges:[next,exit],s:e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l),
   junctions:new Set(),stuck:0,distance:0,seed:6};
  Drivers.fleet.splice(0,Infinity,c);Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
  const R={g:{vt:435.4},networkTrams:[],nearPeds:()=>[]};
  assert(g.legalTurn(e,next,kind)&&g.legalTurn(next,exit,kind));
  const label=id+' against '+kind+' at '+gap;
  for(let i=0;i<500;i++){
   R.g.vt+=.05;Drivers.update(.05,R);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.005),label+' step '+i);
   if(c.distance>2&&b.distance>2)break;
  }
  assert(c.distance>2&&b.distance>2,'blocked '+label);
  Drivers.__releaseJunction(c);Drivers.__releaseJunction(b);
 }
}
`)(require('node:assert/strict'));
