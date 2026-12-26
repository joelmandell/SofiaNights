'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const edge=(way,direction)=>g.edges.find(e=>e.sourceWayId===way&&e.direction===direction);
const a=edge('907861146','reverse'),b=edge('19790611','forward');
function poses(a,b,kind){
  const ao=g.laneOffset(a,0,kind).off,bo=g.laneOffset(b,0,kind).off;
  return Array.from({length:127},(_,i)=>{
    const s=(i-60)*.01;
    return Drivers.place(s<0?{kind,e:a,next:b,s:a.len+s,lane:0,off:ao}:
      {kind,e:b,prev:a,next:b.b.out.find(e=>e.sourceWayId===b.sourceWayId),s,lane:0,off:bo,prevOff:ao});
  });
}
const south=poses(edge('258890155','forward'),a.twin,'semi');
for(const kind of ['semi','van','sedan','police','taxi','hatch']){
 const north=poses(a,b,kind);
 for(const [i,p] of north.entries()){
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off the fork');
  assert(!south.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.005)),
    kind+' overlaps an oncoming trailer');
  if(i){
   const prev=north[i-1];
   assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.015,kind+' position discontinuity');
   assert(Math.abs(p.ang-prev.ang)<.04,kind+' heading discontinuity');
  }
 }
}
`)(require('node:assert/strict'));
