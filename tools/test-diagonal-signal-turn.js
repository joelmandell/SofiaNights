'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(a=>a.sourceWayId==='15067688'&&a.sourceSegment===1&&a.direction==='forward');
const next=e.b.out.find(a=>a.sourceWayId==='672093824');
const kinds=['van','semi','hatch','sedan','police','taxi'];
const queue=[];
for(const side of e.b.incoming){
 if(side===e)continue;
 const exit=e.b.out.find(q=>q!==side.twin);
 for(const kind of kinds){
  const off=g.laneOffset(side,0,kind).off,s=side.len-g.entryStopLine(side,exit,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e:side,next:exit,lane:0,off,s});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  queue.push({kind,p});
 }
}
assert.equal(queue.length,12);
for(const kind of kinds){
 const off=g.laneOffset(e,0,kind).off,l=g.laneOffset(next,0,kind);
 let last;
 for(let i=-70;i<=70;i++){
  const p=Drivers.place(i<0?{kind,e,next,lane:0,off,s:e.len+i*.01}:
    {kind,e:next,prev:e,prevOff:off,lane:l.idx,off:l.off,s:i*.01});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' off road at '+i);
  if(last){
   const d=Math.hypot(p.x-last.x,p.y-last.y);
   assert(d>.007&&d<.013&&Math.cos(p.ang-last.ang)>.9998,kind+' discontinuity at '+i);
  }
  for(const q of queue)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.01),
    kind+' hit stopped '+q.kind+' at '+i);
  last=p;
 }
}
`)(require('node:assert/strict'));
