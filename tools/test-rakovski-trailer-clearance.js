'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const kinds=['semi','van','police','taxi','sedan','hatch'];
const e=edge(22896494),next=edge(661793090).twin;
const a=edge(661793090),out=edge(953080942);
Drivers.buses.length=0;
const [truck,turn]=Drivers.fleet;
Drivers.fleet.splice(2);
function setup(c,kind,e,next,s,lane,v){
 Object.assign(c,{kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off,chosen:true,routeEdges:[next],prev:null,
   parking:null,v,speed:v,distance:0,stuck:0,junctions:new Set()});
}
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 setup(truck,'semi',a,out,a.len-.32,0,.49);
 setup(turn,kind,e,next,e.len-VehicleGeometry.size(kind).l-.44,lane,.55);
 Drivers.__indexVehicles();
 assert(Drivers.__claimJunction(truck,a.b,.85));
 const scene={g:{vt:121.25},nearPeds:()=>[],networkTrams:[]};
 for(let i=0;i<100;i++){
  Drivers.update(.05,scene);scene.g.vt+=.05;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(turn),'semi',Drivers.place(truck),.015),
   kind+' lane '+lane+' vs through trailer at step '+i);
 }
 assert.equal(turn.e.id,next.id,'queue did not resume');
 Drivers.__releaseJunction(turn);Drivers.__releaseJunction(truck);
}
`)(assert);
