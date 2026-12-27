'use strict';
// A distant claim is released by actual movement. The stationary
// driver can reconsider the turn but cannot steal the crossing.
const {prefix,code}=require('./traffic-fixture-harness');
const run=new Function('assert','closed',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const graph=Drivers.__roundTest();
const find=id=>graph.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=find(19851627),blocked=find(19851852),other=find(615374340);
assert(e.b.junction&&!e.b.signal);
const car={id:'driver',kind:'sedan',s:e.len-graph.entryStopLine(e,blocked,VehicleGeometry.size('sedan').l),
 e,next:blocked,goal:blocked.b,lane:0,off:graph.laneOffset(e,0,'sedan').off,v:.6,speed:0,seed:42,
 trip:8,distance:0,chosen:true,routeEdges:[blocked],junctions:new Set()};
Drivers.fleet.splice(0,Infinity,car);Drivers.__indexVehicles();
const hold={id:'claim',distance:0};
other.closed=closed;
const beforePlans=Drivers.diagnostics().routing.plans;
assert(Drivers.__claimJunction(hold,e.b,1));
const start=Drivers.place(car),step=()=>{g.vt+=.05;Drivers.update(.05,R);};
for(let i=0;i<1400;i++){
 step();
 assert.equal(Drivers.__storedOwnerId(e.b),hold.id);
 assert.deepEqual(Drivers.place(car),start);
 assert.equal(car.waitReason,'junction');
 assert.equal(car.trip,8);
 assert.equal(car.goal,blocked.b);
 assert.equal(car.routeEdges.at(-1).b,car.goal);
 if(i<639)assert.equal(car.next,blocked);
 if(i>641)assert.equal(car.next,closed?blocked:other);
}
const d=Drivers.diagnostics();
assert.deepEqual(d.carWaits.longByReason,{junction:1});
if(closed){
 assert.equal(d.recentRecovery.length,3);
 assert(d.recentRecovery.every(q=>q.reason==='junction'&&q.outcome==='waiting'&&q.nextEdgeId===blocked.id));
 assert(d.recentRecovery.every((q,i,a)=>!i||q.at-a[i-1].at>=16-1e-6));
 assert.equal(d.routing.plans,beforePlans);
 // Reopen while still blocked. Wait for the next legal review and
 // preserve the crossing owner's claim for the entire extra cycle.
 other.closed=false;
 for(let i=0;i<320;i++){
  step();
  assert.equal(Drivers.__storedOwnerId(e.b),hold.id);
  assert.deepEqual(Drivers.place(car),start);
 }
 assert.equal(car.next,other);
 assert.equal(Drivers.diagnostics().routing.plans,beforePlans+1);
}else {
 assert.equal(d.recentRecovery.length,1);
 assert.equal(d.routing.plans,beforePlans+1);
const record=d.recentRecovery[0];
assert.equal(record.reason,'junction');assert.equal(record.outcome,'rerouted');
assert.equal(record.blockedEdgeId,blocked.id);assert.equal(record.nextEdgeId,other.id);
}
hold.distance=1;
for(let i=0;i<120&&car.e===e;i++)step();
assert.equal(car.e,other);
assert.equal(Drivers.diagnostics().carWaits.long,0);
console.log('Retained trip and crossing owner, then cleared via reviewed exit', {closed,seconds:closed?86:70});
`);
for(const closed of [false,true])run(require('node:assert/strict'),closed);
