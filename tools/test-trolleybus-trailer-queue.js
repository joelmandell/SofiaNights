'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),bus=Drivers.buses.find(b=>b.r.id==='9:shape:e9pyb8');
const events=Drivers.__busJunctionEvents(bus.r);
for(const [arm,exit,x] of [[956532189,34605333,30.86],[459903184,459903185,32.06]]){
 const e=g.edges.find(e=>e.sourceWayId===String(arm)&&e.direction==='forward');
 const next=e.b.out.find(q=>q.sourceWayId===String(exit));
 const stop=events.find(q=>q.sig&&q.node.x===x);
 const pose=Drivers.placeBus({...bus,s:stop.s-stop.setback-VehicleGeometry.size(bus.kind).l});
 const kind='semi',lane=0,off=g.laneOffset(e,lane,kind).off;
 for(let i=-85;i<=100;i++){
   const s=i*.005;
   const p=Drivers.place(s<0?{kind,e,next,s:e.len+s,lane,off}:
     {kind,e:next,prev:e,prevOff:off,lane,s,off:g.laneOffset(next,lane,kind).off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,bus.kind,pose,.006),arm+' contact at '+s);
 }
}
const service=Drivers.buses.find(b=>b.r.id==='5:shape:1sbki07');
const back={...service,r:service.r.returnPath,dir:1};
assert.equal(back.r.id,'5:shape:1sbki07:network-return');
const e=g.edges.find(e=>e.sourceWayId==='672412385'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='33851628');
for(let lane=0;lane<e.lanes;lane++)for(const kind of ['hatch','van','semi']){
 const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 const waiting=Drivers.place({e,next,kind,lane,s:e.len-line,off:g.laneOffset(e,lane,kind).off});
 for(let i=-100;i<=100;i++){
   const p=Drivers.placeBus({...back,s:46.08749+i*.005});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,back.kind,p,.006),kind+' clipped on lane '+lane+' at '+i);
 }
}
`)(require('node:assert/strict'));
