'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),types=['semi','van','sedan','police','taxi','hatch'];
const edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const waiting=edge(953080550),link=edge(1291695472),exit=edge(953080099);
const queue=[waiting,exit.twin].flatMap(arm=>types.map(kind=>{
 const next=arm===waiting?exit:waiting.twin;
 const off=g.laneOffset(arm,0,kind).off;
 const s=arm.len-g.entryStopLine(arm,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({e:arm,kind,next,lane:0,off,s});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 return {kind,p};
}));
let checks=0;
for(const kind of types)for(let lane=0;lane<link.lanes;lane++){
 const off=g.laneOffset(link,lane,kind).off,l=g.laneOffset(exit,lane,kind);
 for(let i=-Math.floor(link.len*100);i<=100;i++){
  const c=i<0?{e:link,next:exit,off,lane,s:link.len+i*.01}:
   {e:exit,prev:link,prevOff:off,lane:l.idx,off:l.off,s:i*.01};
  const p=Drivers.place({...c,kind});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const a of queue){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,a.kind,a.p,.015),kind+' '+lane+' '+i+' against '+a.kind);
   checks++;
  }
 }
}
// Reverse priority. A trailer can enter before the van reaches the junction.
for(const kind of types)for(let lane=0;lane<link.lanes;lane++){
 const line=g.entryStopLine(link,exit,VehicleGeometry.size(kind).l);
 assert(line<link.len);
 const q=Drivers.place({kind,e:link,next:exit,off:g.laneOffset(link,lane,kind).off,lane,s:link.len-line});
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 for(const moving of types){
  const off=g.laneOffset(exit.twin,0,moving).off,next=g.laneOffset(waiting.twin,0,moving).off;
  for(let i=-100;i<=100;i++){
   const p=Drivers.place(i<0?{kind:moving,e:exit.twin,next:waiting.twin,lane:0,off,s:exit.len+i*.01}:
    {kind:moving,e:waiting.twin,prev:exit.twin,prevOff:off,lane:0,off:next,s:i*.01});
   assert(VehicleGeometry.roadClear(moving,p.x,p.y,p.ang));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,moving,p,.015),kind+' waiting against '+moving+' '+i);
   checks++;
  }
 }
}
console.log(waiting.id,checks);
`)(assert);
