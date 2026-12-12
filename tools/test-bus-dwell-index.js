'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.stops.some(st=>st.s>.5&&st.s<b.r.len-.5));
const stop=b.r.stops.find(st=>st.s>.5&&st.s<b.r.len-.5);
Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.fleet.splice(0);
Object.assign(b,{s:stop.s,bay:0,wait:.7});
Drivers.__indexVehicles();
const start=Drivers.placeBus(b);
for(let i=0;i<5;i++){
  Drivers.__updateBuses(.05,null);
  const p=Drivers.placeBus(b);
  const rows=Drivers.nearbyVehicles(p.x,p.y,.1).filter(q=>q.actor===b);
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].p,p,'following traffic saw a stale kerb offset during dwell');
  assert.equal(b.s,stop.s);
}
const end=Drivers.placeBus(b);
assert(Math.hypot(end.x-start.x,end.y-start.y)>.01,'fixture never pulled toward the kerb');
`)(assert);
console.log('Dwelling bus occupancy follows lateral movement on every substep');
