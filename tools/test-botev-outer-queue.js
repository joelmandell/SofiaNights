'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=edge(671908756),next=edge(904431763);
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM33:0:0');
const poses=[];
for(let s=0;s<tram.path.len;s+=.02){
 const p=Trams.__pointAt(tram.path,s,1);
 if(p.y>24&&p.y<28.5&&p.x>5&&p.x<8&&p.dy<0)
   poses.push({...p,ang:Math.atan2(p.dy,p.dx)});
}
assert(poses.length>100);
for(const kind of ['sedan','taxi','police','hatch','van','semi']){
 for(let lane=0;lane<e.lanes;lane++){
  const {off}=g.laneOffset(e,lane,kind);
  for(let s=.5;s<=e.len;s+=.025){
   const p=Drivers.place({kind,e,next,s,lane,off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road at '+s);
   for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,0),kind+' overlaps TM33 at '+s);
  }
 }
}
`)(require('node:assert/strict'));
