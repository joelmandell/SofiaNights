'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');

// A westbound bus stopped before the signal must clear the full
// southbound turn, including the rear of a semi in the inside lane.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
for(const [way,approach,lines] of [
 ['422219428',ev=>ev.dx<-.8,['204','304','604','61','72','76','94']],
 ['280653317',ev=>ev.dy<-.8,['200','61','94','N2']]
]){
 const e=g.edges.find(e=>e.sourceWayId===way);
 const waiting=[];
 for(const r of Drivers.__busRoutes()){
  for(const ev of Drivers.__busJunctionEvents(r)){
   if(ev.node.x!==e.b.x||ev.node.y!==e.b.y||!approach(ev))continue;
   const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback);
   const p=Drivers.placeBus({r,kind:r.kind,dir:1,bay:0,s});
   assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' off road');
   waiting.push({id:r.id,p,kind:r.kind});
  }
 }
 assert.deepEqual(waiting.map(w=>w.id.split(':')[0]).sort(),lines);
 assert(e.lanes>0);
 for(const kind of ['semi','sedan','police','hatch','taxi','van']){
  for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
   if(!g.legalTurn(e,next,kind))continue;
   const {off}=g.laneOffset(e,lane,kind),exit=g.laneOffset(next,lane,kind);
   for(let i=-110;i<=60;i++){
    const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane,off}:
     {kind,e:next,prev:e,prevOff:off,lane:exit.idx,off:exit.off,s:i*.01});
    for(const w of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.02),
     kind+' lane '+lane+' clips '+w.id+' at '+i);
   }
  }
 }
}
`)(assert);

// Reverse the order of arrival. A northbound coach can pass while a
// car is still waiting for its downstream junction to clear.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='280653317');
const north=[];
for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
 if(ev.node.x!==e.b.x||ev.node.y!==e.b.y||ev.dy>=-.8)continue;
 for(let i=-100;i<=100;i++)north.push({id:r.id,kind:r.kind,
  p:Drivers.placeBus({r,kind:r.kind,dir:1,bay:0,s:ev.s+i*.01})});
}
assert.equal(north.length,4*201);
for(const kind of ['semi','sedan','police','hatch','taxi','van']){
 for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
  if(!g.legalTurn(e,next,kind))continue;
  const {off}=g.laneOffset(e,lane,kind),s=e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({kind,e,next,s,lane,off});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const w of north)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.02),
   kind+' lane '+lane+' waits inside '+w.id);
 }
}
`)(assert);

// A southbound trolleybus can reach red first. Check each westbound
// service along its actual curved path past the waiting coach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const waits=[],through=[];
for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
 if(ev.node.x!==23.48||ev.node.y!==91.5)continue;
 if(ev.dy>.8){
  const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback);
  const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  waits.push({r,p});
 }else if(ev.dx<-.8){
  for(let i=-150;i<=150;i++)through.push({r,p:Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.01,dir:1,bay:0})});
 }
}
assert.deepEqual(waits.map(q=>q.r.id.split(':')[0]).sort(),['6','7','N2']);
assert(through.some(q=>q.r.id.startsWith('604:')));
for(const {r,p} of waits)for(const q of through)
 assert(!VehicleGeometry.vehicleFootprintsOverlap(q.r.kind,q.p,r.kind,p,.02),r.id+' waits inside '+q.r.id);
console.log('Nansen southbound coach clearance passed',waits.length*through.length);
`)(assert);
