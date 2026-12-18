'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=(id,d)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const side=find(258407815,'forward'),main=find(1224028544,'reverse'),exit=find(1223476496,'reverse');
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,kind,e,s,v){
 Object.assign(c,{kind,e,next:exit,prev:null,parking:null,chosen:true,routeEdges:[exit],s,
  lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
}
const R={g:{vt:22.35},nearPeds:()=>[],networkTrams:[]};
// Seed 0 calendar at 22.35 seconds. Both cars plan to take the south exit.
start(a,'sedan',side,.513995697,.51526844);
start(b,'hatch',main,.702985724,.6326295);
Drivers.__indexVehicles();
let waited=false;
for(let step=0;step<110;step++){
 Drivers.update(.05,R);R.g.vt+=.05;
 const p=Drivers.place(a),q=Drivers.place(b);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0),'overlap at step '+step);
 if(a.stuck>0&&a.e===side)waited=true;
}
assert(waited);
assert(a.e===exit&&a.s>.35&&b.distance>a.distance,'both must progress past the merge');
`)(require('node:assert/strict'));
