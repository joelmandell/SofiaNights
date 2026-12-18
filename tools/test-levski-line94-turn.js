'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1301038792');
const next=e.b.out.find(q=>q.sourceWayId==='157725692');
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:1by35eu');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===e.a);
const b=Drivers.buses[0],scene={g:{vt:95},networkTrams:[],nearPeds:()=>[]};
Drivers.fleet.length=0;Drivers.buses.splice(1);
Object.assign(b,{r,kind:r.kind,s:ev.s-1,dir:1,v:.52,bay:0,distance:0,stop:-1,
  wait:0,dwell:0,junctions:new Set(),retired:false});
Drivers.__indexVehicles();
const owner={id:'turning-car',e,distance:0,junctions:new Set()};
assert(Drivers.__claimJunction(owner,e.a,2));
for(let i=0;i<50;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
const p=Drivers.placeBus(b);
const old=Drivers.placeBus({...b,s:ev.s-VehicleGeometry.size(b.kind).l-.045});
let reproduced=false;
for(const way of ['1301038791','65699525']){
 const prev=e.a.incoming.find(q=>q.sourceWayId===way);
 assert(prev);
 for(const kind of ['sedan','van','semi','hatch','taxi','police']){
  const off=g.laneOffset(e,0,kind).off,prevOff=g.laneOffset(prev,0,kind).off;
  for(let s=-prev.len;s<e.len;s+=.005){
   const q=Drivers.place(s<0?{e:prev,next:e,kind,lane:0,off:prevOff,s:prev.len+s}:
     {prev,prevOff,e,next,kind,lane:0,off,s});
   if(way==='65699525'&&kind==='semi'&&VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,old,0))reproduced=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,p,.01),kind+' clips line 94 at '+s);
  }
 }
}
assert(reproduced,'expected trailer contact at the old line');
Drivers.__releaseJunction(owner);
for(let i=0;i<90;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
assert(b.s>ev.s+.4);
`)(require('node:assert/strict'));
