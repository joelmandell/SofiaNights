'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const spur=find('osm:157694474:segment:0:reverse'),road=find('osm:255070977:segment:0:forward');
const [turn,through]=Drivers.fleet;
Drivers.fleet.splice(2);Drivers.buses.length=0;
function start(c,e,kind,s){
 Drivers.__releaseJunction(c);
 const next=e.b.out.find(q=>q!==e.twin)||e.twin;
 Object.assign(c,{kind,e,next,s,routeEdges:[next],chosen:true,prev:null,parking:null,goal:null,lane:0,
  off:g.laneOffset(e,0,kind).off,speed:.55,v:.55,distance:0,stuck:0,junctions:new Set()});
}
const scene={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
for(const e of [road,road.twin])for(const lead of [-.14,.14]){
 const at=(spur.b.x-e.a.x)*e.dx+(spur.b.y-e.a.y)*e.dy;
 start(turn,spur,'sedan',spur.len-.82);
 start(through,e,'hatch',at-.82+lead);
 Drivers.__indexVehicles();
 let waited=false;
 for(let i=0;i<100;i++){
  scene.g.vt+=.05;Drivers.update(.05,scene);
  const a=Drivers.place(turn),b=Drivers.place(through);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(turn.kind,a,through.kind,b,.006),'Dospat contact at '+i);
  if(turn.waitReason==='junction'||through.waitReason==='junction')waited=true;
 }
 assert(waited);
 assert(turn.e===spur.twin&&turn.s>.5);
 assert(through.e!==e||through.s>at+.5);
}
`)(require('node:assert/strict'));
