'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='1301038792');
const next=e.b.out.find(q=>q.sourceWayId==='157725692'),prev=e.a.incoming.find(q=>q.sourceWayId==='1301038791');
const r=Drivers.__busRoutes().find(r=>r.id==='7:shape:1xxims1').returnPath;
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
for(const kind of ['sedan','van','semi','hatch','taxi','police']){
  const off=g.laneOffset(e,0,kind).off,prevOff=g.laneOffset(prev,0,kind).off;
  for(let s=0;s<e.len;s+=.01){
    const q=Drivers.place({prev,prevOff,e,next,kind,lane:0,off,s});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,p,.01),kind+' clips line 7 at '+s);
  }
}
Drivers.__releaseJunction(owner);
for(let i=0;i<90;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
assert(b.s>ev.s+.4);
`)(require('node:assert/strict'));
