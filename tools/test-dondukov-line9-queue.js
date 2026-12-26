'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1429173845');
const link=e.b.out[0],exit=link.b.out.find(q=>q.sourceWayId==='404864480');
const route=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8');
assert.equal(link.sourceWayId,'951273141');
const kind='hatch',lane=0;
const car={...Drivers.fleet.find(c=>c.kind===kind),kind,e,next:link,prev:null,chosen:true,
 lane,off:g.laneOffset(e,lane,kind).off,s:0,speed:.4,v:.6,routeEdges:[link,exit],junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const scene={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
const phase=()=>Drivers.phase(link.b.signal,link.dx,link.dy,scene.g.vt);
while(!phase().red)scene.g.vt+=.1;
for(let i=0;i<60;i++)Drivers.update(.05,scene);
assert(car.s>0&&car.waitReason==='signal');
for(let i=0;i<=200;i++){
 const p=Drivers.placeBus({r:route,kind:'trolleybus',s:100+i*.01,dir:1,bay:0});
 assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(car),'trolleybus',p,.015),'queued hatch clips trolleybus 9');
}
// Sweep both lane centres independently, including the entry and exit
// tapers, to catch a queue fix that crowds the opposing trolleybus.
function sweep(r,start){
  const poses=[];
  for(let i=0;i<=400;i++){
    const p=Drivers.placeBus({r,kind:r.kind,s:start+i*.01,dir:1,bay:0});
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
    const prev=poses.at(-1);
    if(prev)assert(Math.hypot(prev.x-p.x,prev.y-p.y)<.012);
    poses.push(p);
  }
  return poses;
}
const north=sweep(route,99);
for(const p of sweep(route.returnPath,23)){
  assert(!north.some(q=>VehicleGeometry.vehicleFootprintsOverlap(route.kind,q,route.kind,p,.01)),
    'Opposing line 9 paths overlap');
}
while(!phase().green)scene.g.vt+=.1;
for(let i=0;i<60&&car.e!==exit;i++)Drivers.update(.05,scene);
assert.equal(car.e.id,exit.id);
`)(assert);
