'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const origin=Drivers.buses.find(b=>b.r.id==='280:shape:1l7p3w8');
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='287905046'&&e.direction==='forward');
Drivers.buses.length=Drivers.fleet.length=0;
Drivers.__indexVehicles();
const bus=Drivers.__dispatchBus(origin,{nearPeds:()=>[],networkTrams:[]});
assert(bus);
Drivers.buses.push(bus);
for(let i=0;i<60;i++){
 if(bus.s<.55)assert(Drivers.__junctionHeld(bus,e.b),'early release at '+bus.s);
 Drivers.__tickOfflineBus(.05,null);
}
assert(bus.s>1&&!Drivers.__junctionHeld(bus,e.b));
`)(require('node:assert/strict'));
