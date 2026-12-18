'use strict';
const {prefix,code}=require('./traffic-fixture-harness');

// Trolleybus 9 joins the tunnel at an angle and crosses two of
// the three approach lanes before straightening on the exit.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='157725744'&&e.direction==='forward');
const next=e.b.out.find(f=>f.sourceWayId==='22729886');
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:e9pyb8');
assert.equal(e.lanes,3);
const sweep=[];
for(let i=3080;i<=3320;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:i*.01,dir:1,bay:0});
  sweep.push(p);
}
assert(sweep[121].underground);
assert(Math.hypot(sweep[121].x-e.b.x,sweep[121].y-e.b.y)<.2);
for(let lane=0;lane<e.lanes;lane++)for(const kind of ['semi','sedan','hatch','van']){
  const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  assert(line>0&&line<e.len);
  const off=g.laneOffset(e,lane,kind).off;
  for(let i=0;i<=30;i++){
    const p=Drivers.place({kind,e,next,s:e.len-line-i*.01,lane,off});
    for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.01),
      'Trolleybus 9 clips '+kind+' on tunnel lane '+lane);
  }
}
`)(require('node:assert/strict'));
