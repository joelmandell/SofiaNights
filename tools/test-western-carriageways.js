'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
function trace(ids){
 const edges=ids.map(id=>g.edges.find(e=>e.sourceWayId===String(id)));
 const result=[];
 for(const [j,e] of edges.entries()){
  const prev=edges[j-1],next=edges[j+1];
  for(let lane=0;lane<e.lanes;lane++){
   const off=g.laneOffset(e,lane,'semi').off;
   const prevOff=prev&&g.laneOffset(prev,lane,'semi').off;
   const n=Math.ceil(e.len/.025);
   for(let i=0;i<=n;i++){
    const p=Drivers.place({kind:'semi',e,s:e.len*i/n,lane,off,prev,prevOff,next});
    if(!lane)result.push(p);
    if(p.x>.4)assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang),e.id+' leaves road');
   }
  }
 }
 return result;
}
const east=trace([258849358,671910670,671910669]),west=trace([672999662,141322634]);
assert(east.length>300&&west.length>300);
for(const a of east)for(const b of west){
 if(Math.abs(a.x-b.x)>1)continue;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',a,'semi',b,.01),'opposing truck contact at '+a.x);
}
for(const id of ['141322634','258849358']){
 const edge=g.edges.find(e=>e.sourceWayId===id);
 const s=[...StreetGeometry.nearby(0,19,8,22)].find(q=>q.r===edge.road);
 const marks=StreetGeometry.laneMarks(s);
 assert(marks.length>=2);
 for(let i=0;i<2;i++){
  const [x,y]=marks[i].a;
  const lateral=(y-s.a[1])*s.dx-(x-s.a[0])*s.dy;
  const off=lane=>g.laneOffset(edge,lane,'semi').off;
  assert(Math.abs(lateral-(off(i)+off(i+1))/2)<1e-6,'stripe must bisect adjacent lanes');
 }
}
`)(assert);
