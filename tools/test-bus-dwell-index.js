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
  assert.equal(b.waitReason,"dwell");
}
const end=Drivers.placeBus(b);
assert.equal(b.doorOpen,0,'unassigned stop opened doors');
b.stop=b.r.stops.indexOf(stop);
const rider={boarding:true};
b.boarders=[rider];b.wait=4;
for(let i=0;i<9;i++)Drivers.__updateBuses(.05,null);
assert.equal(b.doorOpen,1);
rider.boarding=false;
Drivers.__updateBuses(.05,null);
assert.equal(b.wait,0);
assert.equal(b.doorOpen,1);
for(let i=0;i<8;i++){
  const prior=b.doorOpen;
  Drivers.__updateBuses(.05,null);
  assert(b.doorOpen<=prior);
  if(prior>0)assert.equal(b.s,stop.s);
}
assert.equal(b.doorOpen,0);
assert(Math.hypot(end.x-start.x,end.y-start.y)>.01,'fixture never pulled toward the kerb');
`)(assert);
console.log('Dwelling bus occupancy follows lateral movement on every substep');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
// Use a real isolated platform so junctions cannot mask acceleration.
const platform=r=>r.stops.find(st=>st.s>1&&st.s<r.len-1&&
 r.stops.every(q=>q===st||Math.abs(q.s-st.s)>1)&&
 Drivers.__busJunctionEvents(r).every(e=>Math.abs(e.s-st.s)>1.5));
const b=Drivers.buses.find(b=>platform(b.r));
Drivers.buses.splice(0,Drivers.buses.length,b);
const target=platform(b.r).s;
for(const dt of [.05,1/30,1/60]){
  Object.assign(b,{s:target-1,v:.5,bay:0,wait:0,stopProfileSpeed:.5,retired:false,layover:0});
  Drivers.__indexVehicles();
  let braking=0,elapsed=0;
  function advance(){
   const start=b.s;
   Drivers.__updateBuses(dt,null);
   elapsed+=dt;
   const travelled=b.s-start;
   assert(travelled>=0&&travelled<=b.v*dt+1e-8);
   if(!b.wait)assert(Math.abs(travelled-b.stopProfileSpeed*dt)<1e-8);
  }
  for(let i=0;i<200&&!b.wait;i++){
   const previous=b.stopProfileSpeed;
   advance();
   assert(b.s<=target);
   if(b.braking)braking++;
   assert(previous-b.stopProfileSpeed<=1.25*dt+1e-6,[previous,b.stopProfileSpeed]);
  }
  assert(braking>=7);
  assert.equal(b.s,target);
  assert.equal(b.stopProfileSpeed,0);
  assert.equal(b.wait,.3);
  assert.equal(b.doorOpen,0);
  let peak=0,closing=false;
  for(let i=0;i<30&&b.wait>0;i++){
    const before=b.doorOpen;
    advance();
    assert.equal(b.s,target);
    assert(b.doorOpen>=0&&b.doorOpen<=1);
    if(b.doorOpen<before)closing=true;
    if(closing)assert(b.doorOpen<=before);
    peak=Math.max(peak,b.doorOpen);
  }
  assert.equal(peak,1);
  assert(closing);
  assert.equal(b.doorOpen,0);
  assert.equal(b.wait,0);
  for(let i=0;i<40&&b.stopProfileSpeed<b.v;i++){
   const prior=b.stopProfileSpeed;
   advance();
   assert(b.stopProfileSpeed>=prior-1e-8&&b.stopProfileSpeed<=prior+1.25*dt+1e-8);
   assert(!b.braking);
  }
  assert.equal(b.stopProfileSpeed,b.v);
  const delay=elapsed-(b.s-target+1)/b.v;
  assert(Math.abs(delay-.7)<=3*dt,[dt,delay]);
}
`)(assert);
console.log('Scheduled stop braking, dwell and departure passed at 20, 30 and 60 Hz');
