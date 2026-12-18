'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1041898722');
const next=e.b.out.find(q=>q.sourceWayId==='475359062');
const r=Drivers.__busRoutes().find(r=>r.id==='78:shape:1yckbqu');
const event=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b);
assert(event&&next);
const scene={g:{vt:25},networkTrams:[],nearPeds:()=>[]};
for(const kind of ["semi","van","taxi","police","hatch","sedan"]){
  const b=Drivers.buses[0],car=Drivers.fleet[0];
  Drivers.buses.splice(1);Drivers.fleet.splice(1);
  Object.assign(b,{r,kind:r.kind,s:event.s-.8,dir:1,v:.52,bay:0,distance:0,stop:-1,
    wait:0,dwell:0,junctions:new Set(),retired:false});
  Object.assign(car,{kind,e,next,s:.1,lane:0,off:0,parking:null,prev:null,v:.655,
    speed:.655,stuck:0,distance:0,chosen:true,routeEdges:[next],junctions:new Set()});
  Drivers.__indexVehicles();
  let waited=false;
  for(let i=0;i<100;i++){
    Drivers.update(.05,scene);
    scene.g.vt+=.05;
    if(b.waitReason==='junction')waited=true;
    assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),b.kind,Drivers.placeBus(b),.01),
      'Bus 78 clips northbound '+kind+' at step '+i);
  }
  assert(waited&&car.e===next&&b.s>event.s+.4,'Both vehicles must clear Panayot Volov after yielding');
}
`)(require('node:assert/strict'));
