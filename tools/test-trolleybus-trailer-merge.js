'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({busQueueRoom,')+`
Drivers.update(.001,null);
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='676214282'&&e.direction==='forward');
const prev=e.a.incoming.find(e=>e.sourceWayId==='96645536');
const next=e.b.out.find(e=>e.sourceWayId==='670649270'&&e.direction==='reverse');
const r=Drivers.__busRoutes().find(r=>r.id==='11:shape:nd8np5');
// Seed 0, seconds 60–63. Replay the leader's measured trajectory
// against the real line 11 path, varying the queue update interval.
assert(prev&&next&&r);
for(const step of [.05,.025,.01]){
 const c={kind:'semi',e,next,lane:0,prev,off:g.laneOffset(e,0,'semi').off,prevOff:g.laneOffset(prev,0,'semi').off};
 const b={r,kind:'trolleybus',dir:1,s:33.47,bay:0};
 let waited=false;
 for(let i=0;i*step<=3;i++){
  const d=.4456219+(i*step-1.95)*.5431;
  const arm=d<0?prev:e;
  Object.assign(c,{e:arm,next:d<0?e:next,prev:d<0?null:prev,
    s:d<0?prev.len+d:d,off:g.laneOffset(arm,0,c.kind).off});
  assert(c.s>=0&&c.s<=arm.len);
  const p=Drivers.place(c);
  Drivers.__moveIndexedVehicle(c,c.kind,p);
  const q=Drivers.placeBus(b);
  const room=g.busQueueRoom(b,q,q.ux,q.uy,step*.49);
  if(room<step*.49)waited=true;
  b.s+=room;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,b.kind,Drivers.placeBus(b),0),'overlap at '+i*step+' s, bus '+b.s);
 }
 assert(waited&&b.s>34.3,'coach should yield then resume');
 Drivers.__indexVehicles();
}
`)(assert);

// Before the downstream merge, the same service meets the circulating
// truck at the north entrance. Check the approach and both short arcs.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({busQueueRoom,')+`
Drivers.update(.001,null);
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest();
const a=g.edges.find(e=>e.sourceWayId==='480520074'&&e.sourceSegment===1);
const b=a.b.out.find(e=>e.sourceWayId==='676214284'),c=b.b.out.find(e=>e.sourceWayId==='676214284');
const exit=c.b.out.find(e=>e.sourceWayId==='96645536');
const r=Drivers.__busRoutes().find(r=>r.id==='11:shape:nd8np5');
for(const dt of [.01,.025,.05]){
 Drivers.__indexVehicles();
 const truck={kind:'semi',lane:0},bus={r,kind:'trolleybus',dir:1,s:31.07,bay:0};
 let waited=false;
 for(let i=0;i*dt<=3;i++){
  const d=.73287+(i*dt-1.25)*.5431;
  const [prev,e,next,s]=d<a.len?[a.a.incoming[0],a,b,d]:
   d<a.len+b.len?[a,b,c,d-a.len]:[b,c,exit,d-a.len-b.len];
  Object.assign(truck,{e,next,prev,s,off:g.laneOffset(e,0,'semi').off,prevOff:g.laneOffset(prev,0,'semi').off});
  assert(s>=0&&s<=e.len);
  const p=Drivers.place(truck);
  Drivers.__moveIndexedVehicle(truck,truck.kind,p);
  const q=Drivers.placeBus(bus),room=g.busQueueRoom(bus,q,q.ux,q.uy,dt*.49);
  if(room<dt*.49)waited=true;
  bus.s+=room;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'trolleybus',Drivers.placeBus(bus),.006),
    'circulating trailer clipped trolleybus at '+i*dt);
 }
 assert(waited&&bus.s>31.7,'coach failed to yield and resume on the roundabout');
}
`)(assert);
