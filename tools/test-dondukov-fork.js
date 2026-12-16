'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const {edges,laneOffset,legalTurn,entryStopLine}=Drivers.__roundTest();
const e=edges.find(e=>e.id==='osm:554835481:segment:0:reverse'),b=edges.find(e=>e.sourceWayId==='157756008');
const kinds=['sedan','hatch','taxi','police','van','semi'];
const poses=[];
 for(const kind of kinds)for(const a of b.a.incoming){
 if(a===e||!legalTurn(a,b,kind))continue;
 for(let lane=0;lane<a.lanes;lane++){
   const from=laneOffset(a,lane,kind),to=laneOffset(b,lane,kind);
   for(let i=-55;i<=120;i++){const p=Drivers.place(i<0?{kind,e:a,next:b,s:a.len+i*.01,lane,off:from.off}:
   {kind,e:b,prev:a,prevOff:from.off,lane:to.idx,off:to.off,s:i*.01});
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang),kind+" off road at "+i);
 poses.push([kind,p]);
  }
 }
}
assert(poses.length>3000);
let checks=0;
for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
 const {off}=laneOffset(e,lane,kind);
 for(const next of e.b.out)if(legalTurn(e,next,kind)){
  const s=e.len-entryStopLine(e,next,VehicleGeometry.size(kind).l);
  assert(s>0);
  const p=Drivers.place({kind,e,next,s,lane,off});
  assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
  for(const [k,q] of poses){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.01),kind+' waits in '+k+' sweep on lane '+lane);
   checks++;
  }
 }
}
assert(checks>50000);
console.log('Dondukov westbound stop line clears Tsar Osvoboditel fork',checks);
`)(assert);
