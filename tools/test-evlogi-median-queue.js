'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(1203490293),next=edge(20275109),a=next.twin,out=edge(256185603);
Drivers.buses.length=0;
const [lead,turn]=Drivers.fleet;
Drivers.fleet.splice(2);
function setup(c,kind,e,next,s,lane,v){
 Object.assign(c,{kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off,chosen:true,routeEdges:[next],prev:null,
   parking:null,v,speed:v,distance:0,stuck:0,junctions:new Set()});
}
for(const kind of ['police','hatch','sedan','taxi','van','semi'])for(let lane=0;lane<e.lanes;lane++){
 setup(lead,'hatch',a,out,a.len-.22,0,.645);
 setup(turn,kind,e,next,e.len-VehicleGeometry.size(kind).l-.60,lane,.726);
 Drivers.__indexVehicles();
 assert(Drivers.__claimJunction(lead,e.b,.22+.38));
 const scene={g:{vt:69.9},nearPeds:()=>[],networkTrams:[]};
 for(let i=0;i<115;i++){
  Drivers.update(.05,scene);scene.g.vt+=.05;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(turn),lead.kind,Drivers.place(lead),.01),
   kind+' lane '+lane+' vs turning hatch at step '+i);
 }
 assert.notEqual(turn.e.id,e.id,'queue did not resume '+kind+' '+lane);
 Drivers.__releaseJunction(turn);Drivers.__releaseJunction(lead);
}
`)(assert);
