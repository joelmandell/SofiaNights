'use strict';
// A sedan must wait for the through truck and then finish crossing.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===id);
const e=edge('1120597863'),main=edge('33851628');
const [car,truck]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function stage(c,e,kind,s,v){
 const lane=g.laneOffset(e,0,kind);
 Object.assign(c,{e,kind,next:e.b.out[0],prev:null,chosen:true,parking:null,s,v,speed:v,
  lane:lane.idx,off:lane.off,stuck:0,junctions:new Set(),routeEdges:null});
}
stage(car,e,'sedan',e.len-1.42,.558);
stage(truck,main,'semi',2.24,.611);
Drivers.__indexVehicles();
let waited=false;
for(let i=0;i<130;i++){
 Drivers.update(.05,null);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),truck.kind,Drivers.place(truck),.02),'Han Krum contact '+i);
 if(car.e===e&&car.speed<.01)waited=true;
}
assert(waited&&car.e!==e,'feeder did not yield and resume');
`)(assert);
