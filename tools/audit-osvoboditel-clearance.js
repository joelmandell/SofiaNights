#!/usr/bin/env node
'use strict';
// Evaluate the current and proposed waiting poses against the whole fitted
// coach sweep. This measures geometric clearance, not observed collisions.
// Route 94 shares this approach, so concurrent occupancy needs a separate
// traffic replay, even when the transverse turn alone has room.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__line:entryStopLine,__busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='220886123'&&e.direction==='reverse');
const next=e.b.out.find(e=>e.sourceWayId==='431859930');
assert(next);
const report=[];
for(const id of ['94:shape:pz6nti','204:shape:13v2x6c','280:shape:1wvya6g']){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 assert(ev,id);
 const sweep=[];
 for(let j=-110;j<=110;j++){
  const at=ev.s+j*.01;
  const path=at>r.len?r.returnPath:r;
  assert(path&&at>=0&&at<=r.len+(r.returnPath?.len||0));
  const p=Drivers.placeBus({r:path,dir:1,kind:'bus',bay:0,s:at>r.len?at-r.len:at});
  assert(Number.isFinite(p.x+p.y+p.ang));
  sweep.push(p);
 }
 const rows=[];
 for(const kind of ['hatch','sedan','police','taxi','van','semi']){
  const lane=g.laneOffset(e,0,kind),body=VehicleGeometry.size(kind).l;
  function contacts(off,line){
   assert(line>=body&&line<=e.len-body);
   const p=Drivers.place({e,next,off,lane:lane.idx,kind,s:e.len-line});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind);
   return sweep.filter(q=>Drivers.__vehicleFootprintsOverlap(kind,p,'bus',q,.012)).length;
  }
  rows.push({kind,current:contacts(lane.off,Drivers.__line(e,next,body)),
   setbackOnly:contacts(lane.off,body+.38),outerAndSetback:contacts(.37,body+.38)});
 }
 report.push({id,samples:sweep.length,rows});
}
console.log(JSON.stringify(report,null,2));
`)(assert);
