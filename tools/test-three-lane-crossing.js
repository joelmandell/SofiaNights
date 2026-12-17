'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='672338624');
const cross=arm.b.incoming.find(e=>e!==arm);
const exit=arm.b.out.find(e=>e.sourceWayId==='157756030');
assert(arm.b.out.some(e=>e.sourceWayId==='1283100161'));
const kinds=['hatch','sedan','police','taxi','van','semi'];
const moving=[];
for(const kind of kinds)for(let lane=0;lane<cross.lanes;lane++){
  if(!g.legalTurn(cross,exit,kind))continue;
  const old=g.laneOffset(cross,lane,kind),next=g.laneOffset(exit,lane,kind);
  for(let i=-65;i<=65;i++){
    const car=i<0?{kind,e:cross,s:cross.len+i*.01,off:old.off,next:exit,lane}:
      {kind,e:exit,s:i*.01,prev:cross,prevOff:old.off,off:next.off,lane:next.idx};
    moving.push({kind,p:Drivers.place(car),lane,i});
  }
}
assert.equal(arm.lanes,3);
assert.equal(cross.lanes,2);
assert(moving.length>=2*131);
let checks=0;
for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++){
  const off=g.laneOffset(arm,lane,kind).off;
  for(const next of arm.b.out){
    if(!g.legalTurn(arm,next,kind))continue;
    const s=arm.len-g.entryStopLine(arm,next,VehicleGeometry.size(kind).l);
    assert(s>0);
    const p=Drivers.place({kind,e:arm,s,off,next,lane});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    for(const q of moving){
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),
        kind+' lane '+lane+' vs '+q.kind+' lane '+q.lane+' at '+q.i);
      checks++;
    }
  }
}
assert(checks>=18*moving.length);
console.log('Three-lane crossing clearance passed',checks);
`)(assert);
