'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),approach=g.edges.find(e=>e.id==='osm:458167915:segment:1:forward');
const exit=approach.b.out.find(e=>e.sourceWayId==='80062578');
const west=g.edges.find(e=>e.id==='osm:69975256:segment:0:forward');
const east=g.edges.find(e=>e.id==='osm:1315532648:segment:0:forward');
const links=g.edges.filter(e=>e.sourceWayId==='1315532647'&&e.direction==='forward');
assert.equal(links.length,1);
assert.equal(approach.lanes,2);
assert.equal(approach.crossingBox.node,approach.b);
assert.equal(west.crossingBox.node,approach.b);
assert.equal(east.twin.crossingBox.node,approach.b);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,route,kind,gap,speed,lane=0){
 Object.assign(c,{e,kind,next:route[0],routeEdges:route.slice(),chosen:true,goal:null,parking:null,prev:null,lane,
  s:e.len-gap,off:g.laneOffset(e,lane,kind).off,v:speed,speed,distance:0,stuck:0,junctions:new Set()});
}
let checks=0;
for(const reverse of [false,true])for(const kind of ['sedan','van','police','hatch','taxi']){
 for(let lane=0;lane<approach.lanes;lane++)for(const delay of [-.5,-.2,0,.2,.5]){
  const target=reverse?west.twin:east;
  start(a,reverse?east.twin:west,[reverse?links[0].twin:links[0],target],kind,1,.5024);
  start(b,approach,[exit],'taxi',1.45+delay,.524,lane);
  Drivers.__indexVehicles();
  const R={g:{vt:401.25},nearPeds:()=>[],networkTrams:[]};
  let waited=false;
  for(let i=0;i<180;i++){
   Drivers.update(.05,R);R.g.vt+=.05;
   const p=Drivers.place(a),q=Drivers.place(b);
   if(a.waitReason==='junction'||b.waitReason==='junction')waited=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,.01),
     kind+' reverse='+reverse+' delay='+delay+' step='+i);
   checks++;
  }
  assert(waited&&a.e===target&&b.e===exit,'both approaches must clear after yielding');
 }
}
console.log('Gurko and September 6th crossing passed',checks);
`)(assert);
