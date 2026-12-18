'use strict';
// The northbound van has already changed edges when the opposing
// trailer reaches the stop line. Its rear still sweeps the approach.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=(id,dir='reverse')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const e=edge(951268898),exit=edge(1183712813),west=edge(951268078,'forward');
const [car,trailer]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function setup(c,kind,e,next,s){
 Object.assign(c,{kind,e,next,s,lane:0,off:g.laneOffset(e,0,kind).off,chosen:true,routeEdges:[next],prev:null,
   parking:null,v:.55,speed:.5,distance:0,stuck:0,junctions:new Set()});
}
setup(car,'van',exit,exit.b.out[0],.02);
car.prev=e;car.prevOff=g.laneOffset(e,0,'van').off;
setup(trailer,'semi',west,e.twin,west.len-.635);
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(car,e.b,.55));
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(west.b.signal,west.dx,west.dy,i).green);
const scene={g:{vt},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<80;i++){
 Drivers.update(.05,scene);
 if(i===2)assert(west.len-trailer.s>=.62,'trailer passed the extended line during the turn');
 assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),trailer.kind,Drivers.place(trailer),.02));
}
assert(trailer.e===e.twin,'trailer failed to resume');
`)(assert);
