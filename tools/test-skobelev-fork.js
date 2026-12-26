'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='690320355');
const next=e.b.out.find(q=>q.sourceWayId==='728202362');
const car=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='9:shape:1ar9uic');
Drivers.fleet.splice(1);
Drivers.buses.splice(0,Infinity,bus);
Object.assign(car,{kind:'hatch',e,next,lane:0,s:.6099382692526698,off:g.laneOffset(e,0,'hatch').off,prev:null,parking:null,
  speed:0,waitReason:'junction'});
Object.assign(bus,{r:bus.r.returnPath,s:38.59704221362257,dir:1,bay:0,v:.54,stop:0,wait:0,retired:false});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(bus,e.a,1));
const p=Drivers.place(car);
for(let i=0;i<60;i++){
  Drivers.__tickOfflineBus(.05,null);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('hatch',p,bus.kind,Drivers.placeBus(bus),.02));
}
assert(bus.s>39,'line 9 stopped on the diverging fork '+bus.s+' '+bus.waitReason);
`)(require('node:assert/strict'));
