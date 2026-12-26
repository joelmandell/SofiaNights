'use strict';
// Time-bounded approach, distance-bounded vehicle and occupied pedestrian
// claims follow different release rules. Test both sides of the spatial index.
const {prefix,code}=require('./traffic-fixture-harness');
const hooks=code.replace('__roundTest:()=>({edges,',
 '__claimStats:()=>({held:junctionOwners.size,cells:junctionClaimBuckets.size}),__roundTest:()=>({edges,');
new Function('assert',prefix+hooks+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const e=edge(23129609),next=edge(280653325),node=e.b;
const held=Drivers.__junctionHeld,claim=Drivers.__claimJunction;
const actors=Array.from({length:2},(_,id)=>({kind:'van',e,next,id,s:0,distance:0,lane:0,off:g.laneOffset(e,0,'van').off}));
const [waiting,other]=actors,strip=Drivers.__vehicleMovement(waiting,node);
const initial=Drivers.__claimStats();
assert.equal(initial.held,0);
function tick(n){for(let i=0;i<n;i++)Drivers.update(.05,null);}
for(let i=0;i<8;i++){
 assert(claim(waiting,node,null,strip));
 tick(29);
 assert(!claim(other,node,null,strip),'contender took an active approach');
 tick(2);
 assert.deepEqual(Drivers.__claimStats(),initial);
 assert(!waiting.junctions.size);
 assert(claim(other,node,.625,strip));
 tick(34);
 assert(held(other,node),'elapsed time released an occupied path');
 assert(!claim(waiting,node,null,strip));
 other.distance+=.624;
 assert(held(other,node),'released before rear clearance');
 other.distance+=.00101;
 assert(!held(other,node));
 assert.deepEqual(Drivers.__claimStats(),initial);
 assert(claim(waiting,node,.625,strip));
 waiting.gone=true;
 assert(claim(other,node,.625,strip),'removed owner blocked the same crossing');
 waiting.gone=false;
 // A late cleanup from the preceding owner must leave its successor alone.
 Drivers.__releaseJunction(waiting);
 assert(held(other,node));
 Drivers.__releaseJunction(other);
 assert.deepEqual(Drivers.__claimStats(),initial);
}
console.log('Approach expiry, occupied rear clearance, removal and spatial claim cleanup passed');
`)(require('node:assert/strict'));
