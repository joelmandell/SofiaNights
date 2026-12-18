'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=(id,dir)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const north=edge(404864481,'forward'),south=edge(953074961,'reverse');
const exit=edge(22893216,'forward');
assert.equal(north.b,south.b);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function stage(c,kind,e,next,gap,v){
 Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:e.len-gap,
  lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
}
stage(a,'hatch',north,exit,.770,.63866);
stage(b,'semi',south,north.twin,1.213,.694);
Drivers.__indexVehicles();
const R={g:{vt:18.7},nearPeds:()=>[],networkTrams:[]};
let waited=false;
for(let i=0;i<100;i++){
 R.g.vt+=.05;
 Drivers.update(.05,R);
 waited ||= b.waitReason==='junction';
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),.01),'turn at '+i);
}
assert(waited&&a.e===exit&&b.e===north.twin,'turn and queue must both clear');
`)(require('node:assert/strict'));
