'use strict';
// Delete the painted stub behind, underneath and ahead of an occupied
// vehicle. The legal actions differ even though all three edits are identical.
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(0,R);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
function edit(add){
  if(add)assert(g.paint('road',56,42,true).ok,'could not restore the test street');
  else { g.road[g.idx(56,42)]=0;g.roadRevision++; }
  Drivers.update(0,R);
}
edit(true);
const graph=Drivers.__roundTest();
const spur=graph.edges.find(e=>e.connector&&!e.closed&&e.a.x===56.5&&e.a.y===42.5);
const [west,east]=spur.b.out.filter(e=>!e.custom);
assert(spur&&east&&west);
const inbound=west.twin;
const step=()=>{g.vt+=.05;Drivers.update(.05,R);};
function stage(id,e,remaining,next){
  const c={id,e,next,s:e.len-remaining,chosen:true,kind:'sedan',lane:0,off:graph.laneOffset(e,0,'sedan').off,
    trip:31,seed:27,distance:2,stuck:0,v:.60,speed:.28,goal:east.b,routeEdges:[next],junctions:new Set()};
  Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
  return c;
}
function close(c){
  const p=Drivers.place(c),trip=Drivers.roadTrips()[0].routeId;
  edit(false);
  assert.deepEqual(Drivers.place(c),p,'map edit moved or rotated '+c.id);
  if(!c.retiring)assert.equal(Drivers.roadTrips()[0].routeId,trip,'changed trip identity');
  assert.equal(Drivers.fleet[0],c);
  const event=Drivers.diagnostics().recentRecovery.at(-1);
  assert.equal(event.vehicleId,c.id);assert.equal(event.trip,c.trip);
  assert.equal(event.reason,'mapClosed');
  assert.equal(event.blockedEdgeId,c.e.closed?c.e.id:spur.twin.id);
  return event.outcome;
}
function reach(c,exit){
  let p=Drivers.place(c);
  for(let i=0;i<240&&!(c.e===exit&&c.s>.3);i++){
    step();
    assert(Drivers.fleet.includes(c)&&!c.retiring&&!c.mapHold,'lost driver '+c.id);
    const q=Drivers.place(c);
    assert(Math.hypot(q.x-p.x,q.y-p.y)<.085,'abrupt motion after edit');
    assert(Drivers.__roadClear(c.kind,q.x,q.y,q.ang),'left pavement');
    p=q;
  }
  assert.equal(c.e.id,exit.id);
  Drivers.__releaseJunction(c);
}
// A cut behind the last axle cannot reroute the driver into the other lane.
const leaving=stage('leaving',spur,.05,west);
assert.equal(close(leaving),'continued');
assert.equal(leaving.next,west);
reach(leaving,west);
edit(true);
// Replan an uncommitted turn. The receiving road and destination remain legal.
const diverted=stage('diverted',inbound,.94,spur.twin);
assert.equal(close(diverted),'rerouted');
assert.equal(diverted.goal,east.b);
assert(diverted.next===east&&diverted.routeEdges[0]===east&&!diverted.routeEdges.some(q=>q.closed));
reach(diverted,east);
edit(true);
// Once on the bend the only continuous pose is the one already published.
const held=stage('held',inbound,.07,spur.twin);
assert(Drivers.__claimJunction(held,inbound.b,1));
const at=Drivers.place(held);
assert.equal(close(held),'waiting');
assert(Object.isFrozen(Drivers.place(held)));
// Two complete signal cycles cannot make the adjacent lane a legal exit.
for(let i=0;i<660;i++){
  step();
  assert.equal(Drivers.place(held),at);
  assert.equal(Drivers.measuredSpeed(held),0);
  assert.equal(Drivers.carOpacity(held),1);
  assert(Drivers.__junctionHeld(held,inbound.b));
  assert(Drivers.nearbyVehicles(at.x,at.y,.1).some(q=>q.actor===held));
}
edit(true);
assert.equal(Drivers.diagnostics().recentRecovery.at(-1).outcome,'resumed');
assert.deepEqual(Drivers.place(held),at);
reach(held,spur.twin);
// If an edit removes the road underneath the body, even another edit
// during the fade must not change its position or make it intangible.
const blocked=stage('blocked',spur,spur.len-.06,east);
const frozen=Drivers.place(blocked);
assert.equal(close(blocked),'retired');
assert.equal(blocked.retiring.reason,'mapClosed');
step();edit(true);step();
assert.equal(Drivers.place(blocked),frozen);
assert(Drivers.nearbyVehicles(frozen.x,frozen.y,.1).some(q=>q.actor===blocked));
assert(Drivers.carOpacity(blocked)>0&&Drivers.carOpacity(blocked)<1);
for(let i=0;i<20;i++)step();
assert(!Drivers.fleet.includes(blocked));
const recent=Drivers.diagnostics().recentRecovery;
assert.equal(recent.at(-1).vehicleId,blocked.id);
recent.at(-1).reason='mutated';
assert.equal(Drivers.diagnostics().recentRecovery.at(-1).reason,'mapClosed');
console.log('Map route recovery',recent.map(e=>e.outcome));
`)(require('node:assert/strict'));

// Block the next edge of a real assigned trip before the junction.
// A legal turnback exists here. Neither the vehicle nor the traveller
// should be replaced when the destination remains reachable.
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(0,R);Drivers.__pauseAdmission();
const c=Drivers.fleet.find(c=>c.id==='car:60'),leg=Drivers.assignRoadTrip(c.id,0);
assert(leg);
Drivers.fleet.splice(0,Infinity,c);Drivers.buses.length=0;Drivers.__indexVehicles();
Drivers.update(.05,R);
const origin=c.e,blocked=c.next,pose=Drivers.place(c),trip=Drivers.roadTrips()[0];
assert.equal(blocked.sourceWayId,'1315643034');
g.occ[g.idx(45,48)]=1;g.roadRevision++;
Drivers.update(0,R);
assert.equal(leg.status,'travelling');
assert(blocked.closed&&c.next===origin.twin&&!c.next.closed);
assert.deepEqual(Drivers.place(c),pose);
assert.equal(Drivers.diagnostics().recentRecovery.at(-1).slot,0);
for(let i=0;i<200&&c.e===origin;i++){
  Drivers.update(.05,R);g.vt+=.05;
  assert.equal(leg.status,'travelling');
  const current=Drivers.roadTrips()[0];
  assert.equal(current.routeId,trip.routeId);
  assert.equal(current.targetKey,trip.targetKey);
  assert.equal(current.slot,0);assert.equal(current.source,'citizen');
}
assert(c.e===origin.twin&&Drivers.fleet[0]===c);
const occupied=g.idx(Math.floor(c.e.b.x),Math.floor(c.e.b.y));
// A second edit physically cuts the return. Report a failed leg
// rather than silently dropping it or recording a false arrival.
g.occ[occupied]=1;g.roadRevision++;
Drivers.update(0,R);
assert.equal(leg.status,'blocked');
const last=Drivers.diagnostics().recentRecovery.at(-1);
assert.equal(last.slot,0);assert.equal(last.reason,'mapClosed');
assert.equal(last.vehicleId,c.id);assert.equal(last.outcome,'retired');
console.log('Citizen turnback retained the assigned traveller and reported a second blocked route');
`)(require('node:assert/strict'));
