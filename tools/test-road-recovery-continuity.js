'use strict';
// Preserve an in-progress steering pose, a vehicle stranded by a
// disconnected route, and the original trip when the road reopens.
const {prefix,code}=require('./traffic-fixture-harness');
const test=code.replace('__roundTest:()=>({edges,','__roundTest:()=>({edges,adoptRailDetour,');
new Function('assert',prefix+test+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const graph=Drivers.__roundTest();
const create=(e,next,s)=>({e,s,next,kind:'sedan',chosen:true,trip:8,id:'retained',seed:42,v:.56,speed:.42,lane:0,
  off:graph.laneOffset(e,0,'sedan').off,goal:next.b,routeEdges:[next],distance:1,junctions:new Set()});
const edges=graph.edges.filter(e=>!e.closed&&!e.round&&e.len>3&&!graph.boardEdge(e.a)&&!graph.boardEdge(e.b));
const options=e=>e.b.out.filter(next=>next!==e.twin&&!next.round&&graph.canLeave(next,'sedan')&&graph.legalTurn(e,next,'sedan'));
const approach=edges.find(e=>options(e).length>=2);
const [blocked,next]=options(approach);
const c=create(approach,blocked,approach.len-.03),prior=Drivers.place(c);
const changed=Drivers.place({...c,next});
assert(Math.abs(prior.ang-changed.ang)>1e-3);
assert(!graph.adoptRailDetour(c,next),'late turn stole a different connector');
assert.deepEqual(Drivers.place(c),prior);assert.equal(c.next,blocked);
c.s=.5;
const straight=Drivers.place(c),plan=[next];
assert(graph.adoptRailDetour(c,next,plan));
assert.deepEqual(Drivers.place(c),straight);
assert.equal(c.routeEdges,plan);assert.equal(c.trip,8);
const log=Drivers.diagnostics().recentRecovery.at(-1);
assert.equal(log.reason,'tram');assert.equal(log.outcome,'rerouted');
assert.equal(log.blockedEdgeId,blocked.id);assert.equal(log.nextEdgeId,next.id);

// Simulate the last legal exit being unavailable at route choice.
// Only an actual topology refresh may restore a continuation.
const e=edges.find(e=>!e.b.signal&&!e.b.junction&&options(e).length===1&&options(e)[0].len>1);
const [exit]=options(e),driver=create(e,exit,e.len-1.25);
driver.next=null;driver.routeEdges=null;
Drivers.fleet.splice(0,Infinity,driver);Drivers.__indexVehicles();
const trip=Drivers.roadTrips()[0].routeId;
const step=()=>{g.vt+=.05;Drivers.update(.05,R);};
for(let i=0;i<200&&!driver.mapHold;i++)step();
assert(driver.mapHold);
const held=Drivers.place(driver);
assert.equal(Drivers.diagnostics().recentRecovery.at(-1).reason,'disconnected');
for(let i=0;i<800;i++){
  step();
  assert.equal(Drivers.fleet[0],driver);assert(!driver.retiring);
  assert.deepEqual(Drivers.place(driver),held);
  assert.equal(Drivers.roadTrips()[0].routeId,trip);
  assert(Drivers.nearbyVehicles(held.x,held.y,.1).some(q=>q.actor===driver));
}
g.roadRevision=(g.roadRevision||0)+1;
Drivers.update(0,R);
assert(!driver.mapHold&&!driver.retiring);
assert.equal(driver.next,exit);assert.deepEqual(Drivers.place(driver),held);
assert.equal(driver.waitReason,null);
assert.equal(Drivers.diagnostics().recentRecovery.at(-1).outcome,'resumed');
for(let i=0;i<240&&driver.e===e;i++)step();
assert.equal(driver.e,exit);
console.log('Rail detour preserved the original pose and a disconnected driver waited 40 seconds then resumed');
`)(require('node:assert/strict'));
