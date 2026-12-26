'use strict';
// Sweep both directions past the one-way feeder, including the offset
// interpolation on either side of the junction.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='940759213');
const cross=arm.b.incoming.filter(e=>e!==arm);
assert.equal(cross.length,2);
const types=['taxi','police','van','semi','hatch','sedan'];
let checked=0;
for(const kind of types)for(const next of arm.b.out){
 if(!g.legalTurn(arm,next,kind))continue;
 const s=arm.len-g.entryStopLine(arm,next,VehicleGeometry.size(kind).l);
 const p=Drivers.place({kind,e:arm,next,s,lane:0,off:g.laneOffset(arm,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const e of cross)for(const moving of types){
  const out=arm.b.out.find(q=>q.sourceWayId!==e.sourceWayId&&q.sourceWayId!=='19851266');
  if(!g.legalTurn(e,out,moving))continue;
  const off=g.laneOffset(e,0,moving).off;
  for(let i=-35;i<=35;i++){
   const pose=i<0?{e,next:out,s:e.len+i/100,off}:
    {e:out,prev:e,prevOff:off,s:i/100,off:g.laneOffset(out,0,moving).off};
   const q=Drivers.place({...pose,kind:moving,lane:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),moving+' at '+i+' clipped '+kind);
   checked++;
  }
 }
}
// Reverse the priority. A right turn from the feeder sweeps back
// toward the nose of an eastbound vehicle waiting on the short link.
const east=cross.find(e=>e.sourceWayId==='1224868379');
const exit=arm.b.out.find(e=>e.sourceWayId==='1224868380');
for(const kind of types){
 if(!g.legalTurn(east,exit,kind))continue;
 const s=east.len-g.entryStopLine(east,exit,VehicleGeometry.size(kind).l);
 assert(s>0);
 const p=Drivers.place({kind,e:east,next:exit,s,lane:0,off:g.laneOffset(east,0,kind).off});
 for(const moving of types){
  if(!g.legalTurn(arm,exit,moving))continue;
  const off=g.laneOffset(arm,0,moving).off;
  for(let i=-45;i<=35;i++){
   const pose=i<0?{e:arm,next:exit,s:arm.len+i/100,off}:
    {e:exit,prev:arm,prevOff:off,s:i/100,off:g.laneOffset(exit,0,moving).off};
   const q=Drivers.place({...pose,kind:moving,lane:0});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving,q,.025),moving+' turning at '+i+' clipped '+kind);
   checked++;
  }
 }
}
assert(checked>10650);
console.log('Feeder cross traffic clearance',checked);
`)(assert);
// Sweep both sides of the lane transition and the scheduled coach paths.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),types=['hatch','taxi','police','van','sedan','semi'];
const routes=Drivers.__busRoutes().flatMap(r=>r.returnPath?[r,r.returnPath]:[r]);
for(const [id,dir,services] of [
 ['615374341','forward',[['1:shape:pun1sw',63.53],['94:shape:2yp6hu:network-return',8.63]]],
 ['1315643034','forward',[]],
 ['672179287','forward',[['6:shape:1qtayt6',11.36]]],
]){
 const arm=g.edges.find(e=>e.sourceWayId===id&&e.direction===dir);
 const moving=[];
 for(const [route,center] of services){
  const r=routes.find(q=>q.id===route);
  assert(r,route);
  for(let i=-100;i<=100;i++)moving.push([r.kind,Drivers.placeBus({r,kind:r.kind,s:center+i*.01,dir:1,bay:0}),route]);
 }
 for(const e of arm.b.incoming)for(const next of arm.b.out){
  if(e===arm||e===next.twin||next===arm.twin)continue;
  for(const kind of types)for(let l=0;l<e.lanes;l++){
   if(!g.legalTurn(e,next,kind))continue;
   const a=g.laneOffset(e,l,kind),b=g.laneOffset(next,a.idx,kind);
   for(let i=-80;i<=80;i++){
    const d=i*.01;
    if(-d>e.len||d>next.len)continue;
    const pose=d<0?{e,next,s:e.len+d,lane:a.idx,off:a.off}:
      {e:next,prev:e,prevOff:a.off,s:d,lane:b.idx,off:b.off};
    moving.push([kind,Drivers.place({...pose,kind}),e.id]);
   }
  }
 }
 assert(moving.some(([kind])=>kind==='semi'));
 for(const kind of types)for(let l=0;l<arm.lanes;l++)for(const next of arm.b.out){
  if(!g.legalTurn(arm,next,kind))continue;
  const s=arm.len-g.entryStopLine(arm,next,VehicleGeometry.size(kind).l);
  const a=g.laneOffset(arm,l,kind);
  const p=Drivers.place({e:arm,kind,next,lane:a.idx,off:a.off,s});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const [other,q,label] of moving){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,q,.02),
    id+' waiting '+kind+' in lane '+l+' struck by '+other+' on '+label);
  }
 }
}
// Reverse the priorities and sweep every legal turn past a stopped bus.
for(const [id,direction] of [['615374341','forward'],['672179286','reverse']]){
 const arm=g.edges.find(e=>e.sourceWayId===id&&e.direction===direction);
 const poses=[];
 for(const kind of types)for(let l=0;l<arm.lanes;l++)for(const next of arm.b.out){
  if(!g.legalTurn(arm,next,kind))continue;
  const a=g.laneOffset(arm,l,kind),b=g.laneOffset(next,a.idx,kind);
  for(let i=-100;i<=100;i++){
   const d=i*.01;
   if(-d>arm.len||d>next.len)continue;
   const pose=d<0?{e:arm,next,s:arm.len+d,lane:a.idx,off:a.off}:
     {e:next,prev:arm,prevOff:a.off,s:d,lane:b.idx,off:b.off};
   poses.push([kind,Drivers.place({...pose,kind})]);
  }
 }
 const checked=new Set();
 for(const r of routes)for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==arm.b.x||ev.node.y!==arm.b.y)continue;
  const s=ev.s-VehicleGeometry.size(r.kind).l-Math.max(.045,ev.setback||0);
  const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id);
  for(const [kind,q] of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,r.kind,p,.02),
    kind+' struck waiting '+r.id);
  checked.add(r.id);
 }
 if(id==='615374341')assert(checked.has('94:shape:2yp6hu:network-return')&&checked.has('1:shape:pun1sw')&&checked.size>=20);
 else assert(checked.size>=6&&checked.has('11:shape:nd8np5'));
}
`)(assert);
