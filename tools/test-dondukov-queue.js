'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const e=find(96644676),next=find(541620979),prev=find(951268898),op=find(951268898,'reverse');
const trams=[];
for(const path of Trams.routes.find(r=>r.id==='TM22').paths)for(let s=0;s<path.len;s+=.01)for(const d of [-1,1]){
 const t=Trams.__pointAt(path,s,d);
 if(t.dx*d>.8&&Math.hypot(t.x-e.b.x,t.y-e.b.y)<2)trams.push({...t,ang:Math.atan2(t.dy,t.dx)});
}
assert(trams.length>50);
for(const kind of ['semi','van','sedan','police','taxi','hatch']){
 const off=g.laneOffset(e,0,kind).off,s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 for(let lane=0;lane<prev.lanes;lane++){
  const prevOff=g.laneOffset(prev,lane,kind).off;
  const p=Drivers.place({kind,e,next,prev,prevOff,off,s,lane:0});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road');
  assert(!trams.some(t=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.005)),kind+' in TM22 path');
  for(let i=0;i<100;i++){
   const q=Drivers.place({kind:'van',e:op,s:i*.01,next:op.b.out[0],lane:0,off:g.laneOffset(op,0,'van').off});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'van',q,.005),kind+' in opposing lane');
  }
 }
}
`)(require('node:assert/strict'));
