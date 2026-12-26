'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.id==='osm:255061237:segment:0:forward');
const [a,b]=Drivers.fleet;
Drivers.buses.length=0;Drivers.fleet.splice(2);
for(const kind of ['hatch','police','van','taxi','sedan']){
 for(const c of [a,b]){
  Drivers.__releaseJunction(c);
  const k=c===a?kind:'police';
  Object.assign(c,{kind:k,e,s:e.len-(c===a?.6:1.12),lane:0,off:g.laneOffset(e,0,k).off,next:e.twin,chosen:true,
   prev:null,parking:null,routeEdges:[e.twin],v:c===a?.48:.73,speed:.48,distance:0,stuck:0,junctions:new Set()});
 }
 for(let i=0;i<130;i++){
  Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(a),b.kind,Drivers.place(b)),kind+' contact '+i);
 }
 assert(a.distance>1.5&&b.distance>1.5,kind+' stalled');
}
`)(assert);
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.id==='osm:255061237:segment:0:forward');
const incoming=e.a.incoming.find(q=>q!==e.twin);
const [a,b]=Drivers.fleet;
Drivers.buses.length=0;Drivers.fleet.splice(2);
for(const c of [a,b]){
 const kind=c===a?'hatch':'police',arm=c===a?incoming:e.twin;
 Object.assign(c,{kind,e:arm,s:arm.len-(c===a?.24:.68),lane:0,off:g.laneOffset(arm,0,kind).off,next:e,chosen:true,
   prev:null,parking:null,routeEdges:[e],v:c===a?.645:.552,speed:.42,distance:0,stuck:0,junctions:new Set()});
}
for(let i=0;i<120;i++){
 Drivers.update(.05,{g:{vt:i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b)),'merge contact '+i);
}
assert(a.distance>1.5&&b.distance>1.5,'merge stalled');
`)(assert);
