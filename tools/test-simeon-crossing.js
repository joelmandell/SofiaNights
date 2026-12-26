'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const west=edge(22893217),east=edge(1355196625);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,route,kind,gap,speed,lane=0){
 Object.assign(c,{e,kind,next:route[0],routeEdges:route.slice(),chosen:true,goal:null,parking:null,prev:null,lane,
  s:e.len-gap,off:g.laneOffset(e,lane,kind).off,v:speed,speed,distance:0,stuck:0,junctions:new Set()});
}
let checks=0;
for(const road of [edge(1189405695),edge(362916614)]){
 const exit=road.b.out.find(e=>g.legalTurn(road,e,'semi'));
 const cross=(west.b.x-road.a.x)*road.dx+(west.b.y-road.a.y)*road.dy;
 for(let lane=0;lane<road.lanes;lane++)for(const kind of ['sedan','van','police','hatch','taxi']){
  for(const dt of [-1.25,-.6,0,.4,1,1.8]){
   start(a,west,[east],kind,2.1,.71);
   start(b,road,[exit],'semi',road.len-cross+1.6+dt,.678,lane);
   Drivers.__indexVehicles();
   const R={g:{vt:73},nearPeds:()=>[],networkTrams:[]};
   let passed=false,cleared=false;
   for(let i=0;i<240;i++){
    Drivers.update(.05,R);R.g.vt+=.05;
    if(a.e===east)passed=true;
    if(b.e===road&&b.s>cross+.4)cleared=true;
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(a),b.kind,Drivers.place(b),.02),
      road.id+' lane '+lane+' '+kind+' offset '+dt+' step '+i);
    checks++;
   }
   assert(passed&&cleared,[road.id,kind,lane,dt,a.s,b.s,a.waitReason,b.waitReason].join(' '));
  }
 }
}
console.log('Tsar Simeon crossing passed',checks);
`)(assert);
