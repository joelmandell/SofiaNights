'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,dir='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===dir);
const e=edge(53562667),next=edge(503016672),out=edge(53562668,'reverse');
const prev=out.a.incoming.find(a=>a.sourceWayId==='28107587'),after=edge(1207733482,'reverse');
assert(e.b===out.a&&next.a===e.b&&after.a===out.b);
for(const kind of ['police','hatch','van','taxi','sedan']){
  const off=g.laneOffset(out,2,kind).off,prevOff=g.laneOffset(prev,2,kind).off;
  function pose(s){
    return Drivers.place(s<0?{kind,e:prev,next:out,lane:2,off:prevOff,s:prev.len+s}:
      {kind,e:out,next:after,prev,prevOff,lane:2,off,s});
  }
  let last=pose(-.56);
  for(let i=-55;i<=211;i++){
    const p=pose(i*.01),dx=p.x-last.x,dy=p.y-last.y,ds=Math.hypot(dx,dy);
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    assert(ds>.007&&ds<.014&&Math.abs(last.ang-p.ang)<.03,kind+' discontinuity at '+i);
    assert(dx*Math.cos(p.ang)+dy*Math.sin(p.ang)>.99*ds,kind+' slides at '+i);
    last=p;
  }
}
// Reconstruct simultaneous progress through the diagonal crossing,
// using the lane distances and speeds measured at replay time 28 s.
for(let i=-60;i<=60;i++){
  const t=i*.01;
  const car=Drivers.place({kind:'police',e:out,next:after,prev,prevOff:g.laneOffset(prev,2,'police').off,
    lane:2,off:g.laneOffset(out,2,'police').off,s:.7714+t*.726});
  const truck=Drivers.place({kind:'semi',e,next,lane:1,off:g.laneOffset(e,1,'semi').off,s:1.9703+t*.572});
  assert(!VehicleGeometry.vehicleFootprintsOverlap('police',car,'semi',truck,.01),'trailer contact at '+t);
}
`)(require('node:assert/strict'));
