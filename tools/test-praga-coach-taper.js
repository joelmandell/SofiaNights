'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='544840019'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='544840016');
const van=Drivers.fleet[0],bus=Drivers.buses.find(b=>b.r.id==='8:shape:u4q8bw');
Drivers.fleet.splice(1);
Drivers.buses.splice(0,Infinity,bus);
Object.assign(van,{kind:'van',e,next,s:e.len-.0338629651,prev:null,parking:null,
  off:g.laneOffset(e,0,'van').off,lane:0,speed:0,waitReason:'tram'});
Object.assign(bus,{s:14.9,dir:1,bay:0,v:.54,stop:0,wait:0,retired:false});
Drivers.__indexVehicles();
const p=Drivers.place(van);
assert(Math.hypot(p.x-10.98125,p.y-73.24179)<.001);
for(let i=0;i<100;i++){
  Drivers.__tickOfflineBus(.05,null);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('van',p,bus.kind,Drivers.placeBus(bus),0),
    'line 8 passes through a van waiting beside the tram bend');
}
assert(bus.waitReason==='queue'&&bus.s>14.9&&bus.s<15.68);
Drivers.fleet.length=0;
Drivers.__indexVehicles();
for(let i=0;i<60;i++)Drivers.__tickOfflineBus(.05,null);
assert(bus.s>16.2,'line 8 did not resume');
`)(require('node:assert/strict'));
