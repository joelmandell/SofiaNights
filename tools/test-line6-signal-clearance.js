'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='15067574'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='1183713098');
const r=Drivers.__busRoutes().find(r=>r.id==='6:shape:iq1b63');
const event=Drivers.__busJunctionEvents(r).find(q=>q.sig&&q.s>67&&q.s<68);
assert(next&&event);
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
  for(let lane=0;lane<e.lanes;lane++){
    const off=g.laneOffset(e,lane,kind).off;
    for(let i=0;i<e.len;i+=.01){
      const car=Drivers.place({kind,e,next,s:i,lane,off});
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,car,r.kind,p,.01),
        kind+' overlaps trolleybus 6 at '+i+' lane '+lane);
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
assert(b.s>=event.s+.4,'Line 6 must clear on green');
`)(require('node:assert/strict'));
