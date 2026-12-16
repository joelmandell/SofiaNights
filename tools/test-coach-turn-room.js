'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__turnRoom:coachTurnRoom,__busRoutes:')+`
Drivers.update(.001,null);
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='220886123'&&e.direction==='reverse');
const next=e.b.out.find(e=>e.sourceWayId==='431859930');
for(const id of ['9:shape:19v0s8h','204:shape:13v2x6c','280:shape:1wvya6g','94:shape:pz6nti']){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 const b={r,kind:'bus',dir:1,bay:0,s:ev.s-1};
 const place=()=>Drivers.__moveIndexedVehicle(b,b.kind,Drivers.placeBus(b));
 place();
 const times=Array.from({length:160},(_,i)=>i/10);
 const green=times.find(t=>Drivers.phase(ev.sig,ev.dx,ev.dy,t).green);
 const red=times.find(t=>Drivers.phase(ev.sig,ev.dx,ev.dy,t).red);
 for(const kind of ['sedan','hatch','van','semi','taxi','police']){
   const {idx:lane,off}=g.laneOffset(e,0,kind),body=VehicleGeometry.size(kind).l;
   const c={kind,e,next,lane,off,v:.6,speed:.5};
   const room=(t,d=.41)=>Drivers.__turnRoom(c,body+d,body,t,.05);
   b.s=ev.s-1;place();
   if(id.startsWith('94:')){assert.equal(room(green),Infinity);continue;}
   assert.equal(room(red),Infinity);
   assert(room(green)<1e-6);
   assert(Math.abs(room(green,.52)-.11)<1e-6);
   assert.equal(room(green,.4),Infinity,'never pull a committed car back');
   b.waitReason='queue';assert.equal(room(green),Infinity);b.waitReason=null;
   const line=g.entryStopLine(e,next,body);
   assert.equal(line,body+.41);
   const car=Drivers.place({...c,s:e.len-line});
   for(let j=-100;j<=100;j++){
     b.s=ev.s+j*.01;
     assert(!Drivers.__vehicleFootprintsOverlap(kind,car,b.kind,Drivers.placeBus(b),.012),id+' '+kind+' '+j);
   }
   b.s=ev.s+.1;place();assert(room(red)<1e-6);
   b.s=ev.s+.9;place();assert.equal(room(green),Infinity);
 }
 Drivers.__indexVehicles();
}
// Trolley 6 uses a fitted return path through the same signal as 604.
const routes=Drivers.__busRoutes();
const returning=routes.find(r=>r.id==='6:shape:qhsoos').returnPath;
const approach=routes.find(r=>r.id==='604:shape:13v2x6c');
const crossing=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===41.27&&e.node.y===83.53);
const signal=crossing(approach),turn=crossing(returning);
const waiting=Drivers.placeBus({r:approach,dir:1,kind:'bus',bay:0,
 s:signal.s-VehicleGeometry.size('bus').l-signal.setback});
assert(VehicleGeometry.roadClear('bus',waiting.x,waiting.y,waiting.ang));
const held=Drivers.placeBus({r:returning,dir:1,kind:'trolleybus',bay:0,
 s:turn.s-VehicleGeometry.size('trolleybus').l-turn.setback});
for(let i=-200;i<=200;i++){
 const crossingBus=Drivers.placeBus({r:approach,dir:1,s:signal.s+i*.005,kind:'bus',bay:0});
 assert(!Drivers.__vehicleFootprintsOverlap('bus',crossingBus,'trolleybus',held,.015),'6 clipped by through coach '+i);
 const p=Drivers.placeBus({r:returning,dir:1,s:turn.s+i*.005,kind:'trolleybus',bay:0});
 assert(!Drivers.__vehicleFootprintsOverlap('bus',waiting,'trolleybus',p,.015),'604 clipped during trolley return '+i);
}
`)(assert);
// Seed 0, second 343. Sweep the crossing and return curves against
// every lane and both onward movements, including the queued trailer.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280990338'&&e.direction==='reverse');
for(const id of ['604:shape:13v2x6c','9:shape:19v0s8h','76:shape:13v2x6c','204:shape:13v2x6c']){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 const poses=Array.from({length:201},(_,i)=>Drivers.placeBus({r,kind:'bus',dir:1,bay:0,s:ev.s-1+i*.01}));
 for(const next of e.b.out.filter(x=>x!==e.twin))for(let lane=0;lane<e.lanes;lane++){
  for(const kind of ['semi','sedan','police','hatch','taxi','van']){
   const off=g.laneOffset(e,lane,kind).off,body=VehicleGeometry.size(kind).l;
   const s=e.len-g.entryStopLine(e,next,body);
   const p=Drivers.place({kind,e,next,s,lane,off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,.02),
    id+' through lane '+lane+' hit waiting '+kind);
  }
 }
}
`)(assert);
console.log('Turning coach clearance, through traffic and release passed');
