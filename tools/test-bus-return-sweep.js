'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const routes=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean);
const path=id=>routes.find(r=>r.id===id);
const pose=(r,s)=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
// Simulated return shapes and scheduled routes take different chords
// across these turns. Check every exposed waiting lane on both roads.
for(const [x,y,id,approach] of [
 [32.06,67.51,'7:shape:1xxims1:network-return',e=>e.dx<-.95],
 [78.2,58.25,'604:shape:13v2x6c',e=>e.dx>.65&&e.dy>.65]
]){
 const event=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===x&&e.node.y===y);
 const leader=path(id),turn=event(leader);
 const sweep=Array.from({length:501},(_,i)=>pose(leader,turn.s+(i-250)*.004));
 const queue=routes.filter(r=>event(r)&&approach(event(r)));
 assert(queue.some(r=>r.id===(x===32.06?'6:shape:1qtayt6':'5:shape:8dojjn')));
 for(const r of queue){
  const light=event(r),stop=pose(r,light.s-VehicleGeometry.size(r.kind).l-light.setback);
  assert(VehicleGeometry.roadClear(r.kind,stop.x,stop.y,stop.ang),r.id+' leaves road');
  for(const p of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,stop,leader.kind,p,.02),id+' clips '+r.id);
 }
}
function bus(id,s,v){
 const r=path(id);
 return {id,r,kind:r.kind,s,dir:1,v,speed:v,bay:0,distance:0,stop:-1,wait:0,junctions:new Set(),retired:false};
}
// Start both vehicles before their stop lines. Exercise different
// arrival times and both processing orders, including a standing merge.
for(const [leader,head,speed,follower,tail,cruise,time] of [
 ['6:shape:qhsoos',7.544820,.64,'7:shape:1xxims1:network-return',14.603422,.61,369.35],
 ['7:shape:1xxims1:network-return',15.322233,.61,'7:shape:1w6o8rd',6.553698,.61,371.70],
 ['6:shape:qhsoos:network-return',47.851959,.64,'204:shape:13v2x6c',80.548825,.64,155.70],
 ['2:shape:c9niww',103.003079,0,'9:shape:1ar9uic',78.858775,.62,238.50]
]){
 for(const reverse of [false,true])for(const offset of [-.08,0,.08]){
  const lead=speed?2.5:1;
  const a=bus(leader,head-speed*lead,speed||.57),b=bus(follower,tail-cruise*lead+offset,cruise);
  if(!speed)a.wait=2.2;
  const scene={g:{vt:time-lead},nearPeds:()=>[],networkTrams:[]};
  Drivers.buses.splice(0,Infinity,...(reverse?[b,a]:[a,b]));
  Drivers.__indexVehicles();
  const label=leader+' vs '+follower+' offset '+offset;
  for(let i=0;i<130;i++){
   scene.g.vt+=.05;
   Drivers.__tickOfflineBus(.05,scene);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.placeBus(a),b.kind,Drivers.placeBus(b)),label+' contact at '+i);
  }
  // The merged queue reaches a second red light just beyond the taper.
  assert(a.distance>(speed?2:.65)&&b.distance>(speed?2:1),label+' failed to advance');
  Drivers.__releaseJunction(a);Drivers.__releaseJunction(b);
 }
}
`)(require('node:assert/strict'));
