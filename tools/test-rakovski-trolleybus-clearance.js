const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(), paths=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]);
// Sample both directions of travel independently so a timetable change
// cannot mask an overlap on the two Rakovski approaches.
for(const [id,route,s] of [
  [953076867,'9:shape:1ar9uic',20.56],
  [26641378,'9:shape:e9pyb8:return:9:shape:1ar9uic',31.695]
]){
  const e=g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
  const r=paths.find(r=>r?.id===route),next=e.b.out.find(q=>q.dx*e.dx+q.dy*e.dy>.9);
  assert(next&&r&&e.lanes>0);
  const poses=[];
  for(let i=-100;i<=100;i++){
    const p=Drivers.placeBus({r,kind:r.kind,s:s+i*.01,dir:1,bay:0});
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),route+' off road');
    const prev=poses.at(-1);
    if(prev)assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.012,route+' discontinuity');
    poses.push(p);
  }
  for(const kind of ['semi','van','hatch','police','taxi','sedan']){
    for(let lane=0;lane<e.lanes;lane++){
      const off=g.laneOffset(e,lane,kind).off;
      for(let i=0;i<e.len;i+=.01){
        const p=Drivers.place({kind,e,next,s:i,lane,off});
        assert(!poses.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,r.kind,q,.01)),
          id+' '+kind+' lane '+lane+' at '+i+' overlaps '+route);
      }
    }
  }
}
`)(require('node:assert/strict'));
