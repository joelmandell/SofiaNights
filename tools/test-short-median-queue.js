'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const run=new Function('assert','trucks',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(280990336),link=find(1341771838),out=find(256185602),feed=find(20275107);
const [a,b]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,kind,road,lane,remain,v,next,route){
 Object.assign(c,{kind,e:road,next,prev:null,parking:null,chosen:true,routeEdges:route,s:road.len-remain,
  lane,off:g.laneOffset(road,lane,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
}
const R={g:{vt:trucks?422.7:86.7},nearPeds:()=>[],networkTrams:[]};
if(trucks){
 start(a,'semi',e,0,1.35,.62,link.twin,[link.twin,feed.twin]);
 start(b,'semi',feed,0,1.30,.67,link,[link,out]);
}else{
 start(a,'sedan',e,1,1.10,.48,link.twin,[link.twin,feed.twin]);
 start(b,'van',feed,0,1.05,.54,link,[link,out]);
}
Drivers.__indexVehicles();
let passed=false;
for(let i=0;i<350;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 if(b.e===out&&b.s<.25&&a.e===e&&a.waitReason==='signal')passed=true;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),0),'overlap at '+i);
}
assert(passed,'turning vehicle must pass the red queue');
assert(a.e!==e&&b.e===out,'both vehicles must clear');
`);
for(const trucks of [false,true])run(require('node:assert/strict'),trucks);
