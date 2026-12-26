'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),boxes=e=>[e.crossingBox,...(e.extraCrossings||[])].filter(Boolean);
const covered=new Set();
for(const e of g.edges)for(const box of boxes(e)){
 const node=box.node;if(!node.throughId)continue;
 covered.add(node.throughId);
 assert(!node.incoming.some(q=>node.throughApproaches.includes(q)));
 assert(!node.out.some(q=>node.throughApproaches.includes(q)));
 for(const link of node.throughApproaches)assert(boxes(link).some(b=>b.node===node&&b.through));
 for(const arm of node.incoming)assert(boxes(arm).some(b=>b.node===node));
}
assert(covered.has(258307290),'missing Han Krum merge');
const arm=g.edges.find(e=>e.sourceWayId==='1312415700'),node=arm.b;
const [road]=node.throughApproaches;
assert.equal(road.sourceWayId,'230377102');assert(node.junction);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,at,gap,kind,lane){
 Drivers.__releaseJunction(c);
 const next=e.b.out.find(q=>q!==e.twin);
 Object.assign(c,{e,kind,next,routeEdges:[next],chosen:true,goal:null,parking:null,prev:null,lane,
  s:at-gap,off:g.laneOffset(e,lane,kind).off,v:.55,speed:.55,distance:0,stuck:0,junctions:new Set()});
}
for(const lead of [-.22,.22])for(let lane=0;lane<road.lanes;lane++){
 start(a,arm,arm.len,1,'sedan',0);
 start(b,road,road.len+boxes(road).find(b=>b.node===node).offset,1+lead,'taxi',lane);
 Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 let waited=false;
 for(let i=0;i<120;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),.01));
  if(a.waitReason==='junction'||b.waitReason==='junction')waited=true;
 }
 assert(waited&&a.distance>1.8&&b.distance>1.8);
}
console.log(covered.size,'through junctions indexed');
`)(require('node:assert/strict'));
