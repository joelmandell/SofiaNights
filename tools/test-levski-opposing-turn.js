'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='28107681'&&e.direction==='reverse');
const next=e.b.out.find(q=>q.sourceWayId==='1189701283');
const moving=[];
for(const kind of ['semi','van','hatch','taxi','police','sedan'])for(let lane=0;lane<e.lanes;lane++){
 if(!g.legalTurn(e,next,kind))continue;
 const a=g.laneOffset(e,lane,kind),b=g.laneOffset(next,lane,kind);
 for(let i=-100;i<=100;i++)moving.push([kind,Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane,off:a.off}:
 {kind,e:next,prev:e,prevOff:a.off,lane:b.idx,s:i*.01,off:b.off})]);
}
assert(moving.some(([kind])=>kind==='semi'));
// A northbound trailer must stop before its nose enters that same sweep.
const approach=e.b.incoming.find(q=>q.sourceWayId==='287905046');
const exit=e.b.out.find(q=>q.sourceWayId==='28107681');
for(const kind of ['semi','van','hatch','taxi','police','sedan']){
 const s=approach.len-g.entryStopLine(approach,exit,VehicleGeometry.size(kind).l);
 for(let lane=0;lane<approach.lanes;lane++){
  const off=g.laneOffset(approach,lane,kind).off;
  const p=Drivers.place({kind,e:approach,next:exit,s,lane,off});
  assert(s>0&&VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  assert(!moving.some(([k,q])=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015)),
    kind+' blocks opposing left turn in lane '+lane);
 }
}
const routes=new Set();
for(const r of Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean)){
 const event=Drivers.__busJunctionEvents(r).find(t=>t.node.x===e.b.x&&t.node.y===e.b.y&&t.dy<-.8);
 if(!event)continue;
 routes.add(r.id);
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 while(!Drivers.phase(event.sig,event.dx,event.dy,R.g.vt).green)R.g.vt+=.05;
 const lane=g.laneOffset(e,0,'semi');
 for(const claimed of [false,true]){
 const owner={kind:'semi',e,next,s:e.len-1.1,lane:lane.idx,off:lane.off,distance:0,junctions:new Set()};
 if(claimed)assert(Drivers.__claimJunction(owner,e.b,1));
 else Drivers.fleet.push(owner);
 const b={r,kind:r.kind,id:r.id,s:event.s-.8,dir:1,v:.55,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
 Drivers.buses.push(b);Drivers.__indexVehicles();
 for(let i=0;i<32;i++)Drivers.__updateBuses(.05,R);
 const p=Drivers.placeBus(b);
 assert.equal(b.waitReason,'junction',r.id);
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 for(const [kind,q] of moving)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.kind,p,.01),
  r.id+' overlaps turning '+kind);
 if(claimed)Drivers.__releaseJunction(owner);
 else {Drivers.fleet.length=0;Drivers.__indexVehicles();}
 for(let i=0;i<100&&b.s<=event.s;i++)Drivers.__updateBuses(.05,R);
 assert(b.s>event.s,r.id+' failed to leave on green');
 Drivers.__releaseJunction(b);Drivers.buses.length=0;Drivers.__indexVehicles();
 }
}
assert(routes.has('11:shape:fvepa6')&&routes.size>=11);
`)(assert);
