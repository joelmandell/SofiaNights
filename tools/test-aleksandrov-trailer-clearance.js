'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const kinds=['semi','van','police','taxi','sedan','hatch'];
const east=edge(609935109),link=edge(609935112),west=edge(609935111);
Drivers.buses.length=0;
for(const kind of kinds){
  const waitingCar={};Drivers.fleet.splice(0,Infinity,waitingCar);
  const blocker={distance:0};
  Object.assign(waitingCar,{kind,e:east,next:link,s:east.len-.82,chosen:true,routeEdges:[link,edge(566099550),edge(609935114)],
   lane:0,off:g.laneOffset(east,0,kind).off,prev:null,parking:null,v:.64,speed:.64,distance:0,junctions:new Set()});
  Drivers.__indexVehicles();
  assert(Drivers.__claimJunction(blocker,link.b,1));
  const scene={g:{vt:130},nearPeds:()=>[],networkTrams:[]};
  for(let i=0;i<60;i++)Drivers.update(.05,scene);
  assert.equal(waitingCar.e.id,east.id);
  const p=Drivers.place(waitingCar);
  for(const prev of west.a.incoming)for(let lane=0;lane<prev.lanes;lane++){
   if(!g.legalTurn(prev,west,'semi'))continue;
   const l=g.laneOffset(west,lane,'semi');
   for(let i=0;i<=120;i++){
    const q=Drivers.place({kind:'semi',e:west,prev,prevOff:g.laneOffset(prev,lane,'semi').off,
     lane:l.idx,off:l.off,s:i*.01,next:edge(566099549)});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.01),prev.id+' lane '+lane+' at '+i);
   }
  }
  Drivers.__releaseJunction(blocker);
  for(let i=0;i<450&&waitingCar.e===east;i++){scene.g.vt+=.05;Drivers.update(.05,scene);}
  assert.notEqual(waitingCar.e.id,east.id);Drivers.__releaseJunction(waitingCar);
}
// The other queue must also clear the trailer arriving from the diagonal.
const approach=edge(56806552),cross=edge(17364799);
// A queue already at its stop line must clear a later arrival from the diagonal.
for(const kind of kinds){
 const s=approach.len-g.entryStopLine(approach,west,VehicleGeometry.size(kind).l);
 const waiting=Drivers.place({kind,e:approach,next:west,lane:0,s,off:g.laneOffset(approach,0,kind).off});
 for(const k of kinds){
  for(let i=-48;i<=100;i++){
   const off=g.laneOffset(cross,0,k).off;
   const p=Drivers.place(i<0?{kind:k,e:cross,next:west,s:cross.len+i*.01,off,lane:0}:
     {kind:k,e:west,prev:cross,prevOff:off,lane:0,off:g.laneOffset(west,0,k).off,s:i*.01});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(k,p,kind,waiting,.01),
    k+' clipped stopped '+kind+' at '+i);
  }
 }
}
const follower={kind:'semi',e:approach,next:west,chosen:true,routeEdges:[west],lane:0,off:g.laneOffset(approach,0,'semi').off,
 s:approach.len-.50,v:.56,speed:.56,distance:0,junctions:new Set()};
const turning={kind:'semi',e:cross,next:west,chosen:true,routeEdges:[west],lane:0,off:g.laneOffset(cross,0,'semi').off,
 s:cross.len-.20,v:.55,speed:.55,distance:0,junctions:new Set()};
Drivers.fleet.splice(0,Infinity,turning,follower);
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(turning,cross.b,1));
for(let i=0;i<10;i++)Drivers.update(.05,{g:{vt:374},nearPeds:()=>[],networkTrams:[]});
const waiting=Drivers.place(follower);
for(let i=-45;i<=100;i++){
 const off=g.laneOffset(cross,0,'semi').off;
 const p=Drivers.place(i<0?{kind:'semi',e:cross,next:west,s:cross.len+i*.01,off,lane:0}:
   {kind:'semi',e:west,prev:cross,prevOff:off,lane:0,off:g.laneOffset(west,0,'semi').off,s:i*.01});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'semi',waiting,.01),'crossing trailer clipped queue at '+i);
}
`)(assert);
