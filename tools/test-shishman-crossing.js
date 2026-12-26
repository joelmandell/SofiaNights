'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const a=edge(19851266),b=edge(503016691);
assert.equal(a.crossingBox.node,b.crossingBox.node);
const node=a.crossingBox.node;
for(const e of [a,b]){
 assert(Math.hypot(e.a.x+e.dx*e.crossingStart-node.x,e.a.y+e.dy*e.crossingStart-node.y)<1e-6);
 assert(Math.abs(e.crossingStart-(e.len+e.crossingBox.offset))<1e-12);
}
const [first,second]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,kind,lane,gap){
 Drivers.__releaseJunction(c);
 Object.assign(c,{e,kind,next:e.b.out[0],routeEdges:[e.b.out[0]],chosen:true,goal:null,parking:null,prev:null,lane,
  s:e.crossingStart-gap,off:g.laneOffset(e,lane,kind).off,v:.55,speed:.55,distance:0,stuck:0,junctions:new Set()});
}
for(const kind of ['sedan','van','semi'])for(const lane of [0,1])for(const offset of [-.25,0,.25]){
 start(first,a,kind,0,1.3);
 start(second,b,'van',lane,1.3+offset);
 Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 let waiting=false;
 for(let i=0;i<200;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(first),'van',Drivers.place(second),.01));
  if(first.waitReason==='junction'||second.waitReason==='junction')waiting=true;
 }
 assert(waiting);
 assert(first.s>a.crossingStart+.65&&second.s>b.crossingStart+.65);
 assert(!first.junctions.size&&!second.junctions.size);
}
`)(require('node:assert/strict'));
