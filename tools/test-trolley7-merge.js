'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(1301038791),prev=find(65699525).twin,exit=find(1301038792);
assert(prev.b===e.b&&exit.a===e.b);
assert.equal(e.lanes,3);
const kinds=['semi','van','police','taxi','sedan','hatch'];
const waiting=[];
for(const next of e.b.out)for(let lane=0;lane<e.lanes;lane++)for(const kind of kinds){
 const body=VehicleGeometry.size(kind).l;
 const s=e.len-g.entryStopLine(e,next,body);
 assert(s>body,'rear blocks upstream link');
 const p=Drivers.place({kind,e,next,s,lane,off:g.laneOffset(e,lane,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 waiting.push([kind,p]);
}
for(const kind of kinds)for(let lane=0;lane<prev.lanes;lane++){
 const off=g.laneOffset(exit,lane,kind).off,prevOff=g.laneOffset(prev,lane,kind).off;
 for(let i=-59;i<=27;i++){
  const s=i/100;
  const p=Drivers.place(s<0?{kind,e:prev,prev:find(255069197),prevOff:g.laneOffset(find(255069197),0,kind).off,next:exit,s:prev.len+s,lane,off:prevOff}:
    {kind,e:exit,next:find(157725692),s,lane,off,prev,prevOff});
  for(const [k,q] of waiting)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),kind+' against '+k+' in lane '+lane+' at '+s);
 }
}
`)(require('node:assert/strict'));
