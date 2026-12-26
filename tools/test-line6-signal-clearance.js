'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
for(const route of ['6:shape:iq1b63','11:shape:fvepa6'])new Function('assert','route',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='15067574'&&e.direction==='forward');
const prev=e.a.incoming.find(q=>q.sourceWayId==='672179286');
const next=e.b.out.find(q=>q.sourceWayId==='1183713098');
const r=Drivers.__busRoutes().find(r=>r.id===route);
const event=Drivers.__busJunctionEvents(r).find(q=>q.sig?.x===67.49&&q.sig.y===10.51&&q.dy<-.95);
assert(prev&&next&&event);
const b=Drivers.buses[0],scene={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
Drivers.fleet.length=0;Drivers.buses.splice(1);
Object.assign(b,{r,kind:r.kind,s:event.s-.95,dir:1,v:.52,bay:0,distance:0,stop:-1,
  wait:0,dwell:0,junctions:new Set(),retired:false});
Drivers.__indexVehicles();
const red=t=>Drivers.phase(event.sig,event.dx,event.dy,t).red;
while(!red(scene.g.vt)||!red(scene.g.vt+3))scene.g.vt+=.05;
for(let i=0;i<50;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
assert.equal(b.waitReason,'signal');
const p=Drivers.placeBus(b);
assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
for(const kind of ['police','semi','hatch','sedan','taxi','van']){
  const approach={kind,e:prev,next:e,lane:0,off:g.laneOffset(prev,0,kind).off};
  for(let s=0;s<prev.len;s+=.01){
    const car=Drivers.place({...approach,s});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,p,.01),
      kind+' overlaps '+route+' on approach at '+s);
  }
  for(let lane=0;lane<e.lanes;lane++){
    const off=g.laneOffset(e,lane,kind).off;
    for(let i=0;i<e.len;i+=.01){
      for(const incoming of [null,prev]){
        const car=Drivers.place({kind,e,next,s:i,lane,off,prev:incoming,prevOff:approach.off});
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,p,.01),
          kind+' overlaps trolleybus '+route+' at '+i+' lane '+lane);
      }
    }
  }
}
// A green light alone cannot move the queue into the crossing.
const owner={id:'crossing-car',distance:0,junctions:new Set()};
assert(Drivers.__claimJunction(owner,event.node,2));
const line=b.s;
while(!Drivers.phase(event.sig,event.dx,event.dy,scene.g.vt).green){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
for(let i=0;i<20;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
  assert.equal(b.s,line,'Trolleybus crept into an occupied crossing');
}
Drivers.__releaseJunction(owner);
for(let i=0;i<400&&b.s<event.s+.4;i++){
  Drivers.update(.05,scene);
  scene.g.vt+=.05;
}
assert(b.s>=event.s+.4,route+' must clear on green');
`)(require('node:assert/strict'),route);
