'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),routes=Drivers.__busRoutes();
const out=g.edges.find(e=>e.sourceWayId==='608148980'&&e.direction==='reverse');
const prev=out.a.incoming.find(e=>e.sourceWayId==='53562670');
assert(g.legalTurn(prev,out,'semi'));
const cars=[];
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 for(let lane=0;lane<prev.lanes;lane++){
  const a=g.laneOffset(prev,lane,kind),b=g.laneOffset(out,lane,kind);
  for(let i=-55;i<=55;i++){
   const c=i<0?{kind,e:prev,next:out,lane,off:a.off,s:prev.len+i*.01}:
     {kind,e:out,prev,prevOff:a.off,lane:b.idx,off:b.off,s:i*.01};
   cars.push({kind,p:Drivers.place(c)});
  }
 }
}
const checked=new Set();
for(const r of routes)for(const ev of Drivers.__busJunctionEvents(r)){
 if(ev.node.x!==58.87||ev.node.y!==60.99||ev.dx<=.6||ev.dy>=-.7)continue;
 const s=ev.s-VehicleGeometry.size(r.kind).l-ev.setback;
 const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const car of cars)assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,car.p,r.kind,p,.015),
   car.kind+' crosses the nose of '+r.id);
 checked.add(r.id);
}
assert(checked.has('94:shape:2yp6hu')&&checked.has('5:shape:1sbki07'));
console.log('Checked diagonal turn against '+checked.size+' approaches');
const seen=new Set();
for(const [approach,depart] of [['1341771838','256185602'],['280990338','53562669']]){
 const a=g.edges.find(e=>e.sourceWayId===approach&&e.direction===(approach==='280990338'?'reverse':'forward'));
 const b=a.b.out.find(e=>e.sourceWayId===depart);
 const queue=[];
 for(const r of routes)for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==a.b.x||ev.node.y!==a.b.y||!(approach==='280990338'?ev.dx<-.6&&ev.dy>.5:ev.dy<-.6))continue;
  const s=ev.s-VehicleGeometry.size(r.kind).l-ev.setback;
  queue.push({kind:r.kind,id:r.id,p:Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0})});
  seen.add(r.id);
 }
 for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<a.lanes;lane++){
  const off=g.laneOffset(a,lane,kind).off,after=g.laneOffset(b,lane,kind);
  for(let i=-55;i<=55;i++){
   const p=Drivers.place(i<0?{kind,e:a,next:b,lane,off,s:a.len+i*.01}:
     {kind,e:b,prev:a,prevOff:off,lane:after.idx,off:after.off,s:i*.01});
   for(const q of queue)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.015),
     approach+' '+kind+' lane '+lane+' at '+i+' hits '+q.id);
  }
 }
}
assert(seen.has('204:shape:g3iy6e')&&seen.has('604:shape:13v2x6c'));
`)(require('node:assert/strict'));
