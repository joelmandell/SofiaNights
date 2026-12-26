'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),boxes=e=>[e.crossingBox,...(e.extraCrossings||[])].filter(Boolean);
const covered=new Set();
for(const e of g.edges)for(const box of boxes(e)){
 const n=box.node;
 if(!n.osmId)continue;
 covered.add(n.osmId);
 const at=e.len+box.offset;
 assert(Math.hypot(n.x-e.a.x-e.dx*at,n.y-e.a.y-e.dy*at)<1e-6);
 assert(!n.out.length&&!n.incoming.length,'yield point added a turn');
 for(const q of n.throughApproaches){
   assert(q.a.out.includes(q)&&q.b.incoming.includes(q),'against one-way traffic');
   assert(boxes(q).some(b=>b.node===n));
 }
 assert.equal(new Set(n.throughApproaches.map(q=>q.sourceWayId)).size,2);
}
assert.deepEqual(covered,new Set(SOFIA_INTERIOR_CROSSINGS.map(row=>row[0])));
// The boundary truncates one arm of each chord at Dospat. Both
// forward lanes still have room to wait clear of the shared node.
const clipped=boxes(g.edges.find(e=>e.sourceWayId==='157694526')).find(b=>b.node.osmId===2583583392).node;
assert.equal(clipped.throughApproaches.length,2);
for(const e of clipped.throughApproaches){
 const box=boxes(e).find(b=>b.node===clipped);
 assert(Math.min(e.len+box.offset,-box.offset)>=VehicleGeometry.size('semi').l+box.margin);
}
const n=boxes(g.edges.find(e=>e.sourceWayId==='356654919')).find(b=>b.node.osmId===3232012717).node;
const [first,second]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,kind,lane,gap){
 Drivers.__releaseJunction(c);
 const next=e.b.out.find(q=>q!==e.twin);
 const s=e.len+boxes(e).find(b=>b.node===n).offset-gap;
 assert(s>=0);
 Object.assign(c,{e,kind,next,routeEdges:[next],chosen:true,goal:null,parking:null,prev:null,lane,
  s,off:g.laneOffset(e,lane,kind).off,v:.55,speed:.55,distance:0,stuck:0,junctions:new Set()});
}
const arm=n.throughApproaches.find(e=>e.sourceWayId==='356654919');
for(const road of n.throughApproaches.filter(e=>e!==arm))for(let lane=0;lane<road.lanes;lane++)for(const d of [-.24,.24]){
 start(first,arm,'sedan',0,1.05);
 start(second,road,'semi',lane,1.05+d);
 Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 let waited=false;
 for(let i=0;i<120;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('sedan',Drivers.place(first),'semi',Drivers.place(second),.01));
  if(first.waitReason==='junction'||second.waitReason==='junction')waited=true;
 }
 assert(waited);
 assert(first.distance>1.8&&second.distance>1.8);
}
`)(require('node:assert/strict'));
