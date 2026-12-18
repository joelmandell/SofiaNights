'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const find=id=>Drivers.__busRoutes().find(r=>r.id===id);
Drivers.fleet.length=Drivers.buses.length=0;
function coach(r,s,v){
 return {id:r.id,r,kind:r.kind,s,dir:1,v,speed:v,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set(),retired:false};
}
for(const reverse of [false,true])for(const bend of [false,true]){
 const a=bend?coach(find('2:shape:c9niww'),54.29562,.59):coach(find('7:shape:1xxims1').returnPath,14.58527-.53,.61);
 const b=bend?coach(find('183:shape:1wmedec').returnPath,.015,.60):coach(find('94:shape:1by35eu'),16.65623-.55,.55);
 const scene={g:{vt:bend?76.7:115.2},nearPeds:()=>[],networkTrams:[]};
 Drivers.buses.splice(0,Infinity,...(reverse?[b,a]:[a,b]));
 Drivers.__indexVehicles();
 const pair=a.id+" / "+b.id;
 for(let i=0;i<120;i++){
  scene.g.vt+=.05;
  Drivers.__tickOfflineBus(.05,scene);
  const x=Drivers.placeBus(a),y=Drivers.placeBus(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,x,b.kind,y,.005),pair+' contact at '+i);
 }
 assert(a.distance>2&&b.distance>3,pair+' did not clear');
 Drivers.__releaseJunction(a);Drivers.__releaseJunction(b);
}
`)(require('node:assert/strict'));
