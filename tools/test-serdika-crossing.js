'use strict';
// Calendar replay, seed 42. A taxi used to wait on the short middle
// link instead of upstream, blocking a sedan that held the far crossing.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const road=find(1198210004),link=find(457343665),east=find(566099550),exit=find(609935114);
const input=find(609935109),west=find(609935112),past=find(477273085);
assert(road.b===link.a&&link.b===east.b&&east.b===exit.a);
const make=(id,kind,lane,e,route,v)=>({
 id,kind,lane,e,next:route[0],routeEdges:route,off:g.laneOffset(e,lane,kind).off,
 s:e.len-g.entryStopLine(e,route[0],VehicleGeometry.size(kind).l),speed:0,v,chosen:true,
 seed:1,choice:0,stuck:0,distance:0,junctions:new Set(),goal:past.b
});
let steps=0;
for(const kind of ['hatch','sedan','police','taxi','van','semi']){
 const lane=0,car=make('north',kind,lane,road,[link,exit,past],.58084);
 const crossing=make('east','sedan',1,input,[west,east,exit,past],.51413);
 crossing.s=input.len-.25;
 const R={g:{vt:17.5},nearPeds:()=>[],networkTrams:[]};
 Drivers.fleet.splice(0,Infinity,car,crossing);Drivers.__indexVehicles();
 let waited=false,entered=false,cleared=false,north=false;
 for(let i=0;i<640;i++){
  R.g.vt=17.5+i*.05;Drivers.update(.05,R);steps++;
  const p=Drivers.place(car),q=Drivers.place(crossing);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,crossing.kind,q,.015),kind+' blocked eastbound at '+R.g.vt);
  if(car.e===road&&car.waitReason==='signal'){
   assert(Math.abs(car.s-(road.len-g.entryStopLine(road,link,VehicleGeometry.size(kind).l)))<1e-6);
   waited=true;
  }
  if(crossing.e===east)entered=true;
  if(crossing.e===exit)cleared=true;
  if(car.e===link){
   assert(Drivers.__junctionHeld(car,link.b),kind+' entered without a far signal claim');
   north=true;
  }
  assert(!car.retiring&&!crossing.retiring);
  if(cleared&&north)break;
 }
 assert(waited&&entered&&cleared&&north,JSON.stringify({kind,waited,entered,cleared,north,car:car.e.id,reason:car.waitReason,other:crossing.e.id,stop:crossing.waitReason}));
 Drivers.__releaseJunction(car);Drivers.__releaseJunction(crossing);
}
console.log('Serdika crossing',{steps});
`)(require('node:assert/strict'));
