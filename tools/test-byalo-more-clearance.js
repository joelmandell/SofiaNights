'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='980089237'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='691268843');
const routes=new Set();
for(const r of Drivers.__busRoutes()){
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===e.b.signal);
 if(!ev)continue;
 routes.add(r.id);
 const bus=s=>Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
 const coach=bus(ev.s-VehicleGeometry.size(r.kind).l-Math.max(ev.setback||0,.045));
 for(const kind of ['semi','sedan','police','van','hatch','taxi']){
  const off=g.laneOffset(e,0,kind).off,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const stopped=Drivers.place({kind,e,next,lane:0,off,s});
  assert(VehicleGeometry.roadClear(kind,stopped.x,stopped.y,stopped.ang));
  const lane=g.laneOffset(next,0,kind);
  let prev;
  for(let i=-100;i<=100;i++){
   const p=Drivers.place(i<0?{kind,e,next,lane:0,off,s:e.len+i*.01}:
     {kind,e:next,prev:e,prevOff:off,lane:lane.idx,off:lane.off,s:i*.01});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road at '+i);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,coach,.02),kind+' hit waiting '+r.id);
   if(prev){
    const step=Math.hypot(p.x-prev.x,p.y-prev.y);
    assert(step>.004&&step<.013&&Math.cos(p.ang-prev.ang)>.998,kind+' discontinuity at '+i);
   }
   prev=p;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,stopped,r.kind,bus(ev.s+i*.01),.02),r.id+' hit waiting '+kind);
  }
 }
}
assert(routes.has('11:shape:54v30m')&&routes.has('79:shape:z1hggt'));
`)(require('node:assert/strict'));
