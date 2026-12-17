'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();const g=Drivers.__roundTest();
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
const [lead,follow]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function stage(c,from,to,out,kind){
 const e=edge(from),next=edge(to),s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 Object.assign(c,{kind,e,next,s,prev:null,parking:null,chosen:true,routeEdges:[next,edge(out)],
 lane:0,off:g.laneOffset(e,0,kind).off,v:.65,speed:0,stuck:0,distance:0,junctions:new Set()});
}
stage(lead,280653325,23129354,1050186715,'sedan');
stage(follow,280653323,1050186713,157694431,'sedan');
Drivers.__indexVehicles();
const R={g:{vt:25.55},nearPeds:()=>[],networkTrams:[]};
// The opposite turn must not claim the first signal while it
// blocks the lead vehicle from reserving the second signal.
function reserve(c){
 const body=VehicleGeometry.size(c.kind).l;
 return Drivers.__reserveVehicleCrossing(c,c.e.b,c.e.len-c.s,body,R);
}
assert(Drivers.phase(lead.e.b.signal,lead.e.dx,lead.e.dy,R.g.vt).green);
assert(!reserve(follow),'follower blocked the median');
assert(reserve(lead),'median exit was unavailable');
for(let i=0;i<100;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(lead.kind,Drivers.place(lead),follow.kind,Drivers.place(follow),.01));
}
assert.equal(lead.e,edge(23129354));
assert.equal(follow.e,edge(157694431));
console.log('Vitosha median and following turn cleared');
`)(assert);
