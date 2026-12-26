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

// Reverse the priority. The returning trolleybus has both junctions,
// and the short Skobelev link must keep the waiting vehicle clear.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({busQueueRoom,')+`
Drivers.update(.001,null);
Drivers.buses.length=Drivers.fleet.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='956532189'&&e.direction==='forward');
const next=e.b.out.find(q=>q.sourceWayId==='34605333'),prev=e.a.incoming[0];
const r=Drivers.__busRoutes().find(r=>r.id==='9:shape:1ar9uic').returnPath;
const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
assert(event);
const sweep=[];
for(let i=-150;i<=150;i++){
 const p=Drivers.placeBus({r,kind:'trolleybus',s:event.s+i*.01,dir:1,bay:0});
 assert(VehicleGeometry.roadClear('trolleybus',p.x,p.y,p.ang));
 sweep.push(p);
}
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 assert(line<e.len);
 for(let lane=0;lane<e.lanes;lane++){
  const c={kind,e,next,prev,lane,s:e.len-line,
   off:g.laneOffset(e,lane,kind).off,prevOff:g.laneOffset(prev,lane,kind).off};
  const p=Drivers.place(c);
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  if(lane>0){
   // In the shared lanes the trolleybus must wait for the queue.
   Drivers.__moveIndexedVehicle(c,kind,p);
   const b={r,kind:'trolleybus',dir:1,s:event.s-1.5,bay:0};
   let held=false;
   for(let i=0;i<180;i++){
    if(i===70)Drivers.__indexVehicles();
    const q=Drivers.placeBus(b);
    const room=g.busQueueRoom(b,q,q.ux,q.uy,.0275);
    b.s+=room;
    if(i<70){
     held||=room<.0275;
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,b.kind,Drivers.placeBus(b),0),
      kind+' shared lane '+lane+' hit at '+i);
    }
   }
   assert(held&&b.s>event.s+1,'line 9 must wait and resume');
  }else for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'trolleybus',q,.01),
    kind+' obstructed the returning line 9 turn');
 }
}
`)(require('node:assert/strict'));
