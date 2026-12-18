'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const south=edge(690327060),north=edge(111639651).twin,east=edge(1283100159),west=edge(1125888513);
function sweep(e,next,kind,lane,check){
 const off=g.laneOffset(e,lane,kind).off,l=g.laneOffset(next,lane,kind);
 for(let i=-85;i<=85;i++){
  const c=i<0?{kind,e,next,lane,off,s:e.len+i/100}:
    {kind,e:next,prev:e,prevOff:off,lane:l.idx,off:l.off,s:i/100};
  check(Drivers.place(c),i);
 }
}
const kinds=['semi','van','sedan','police','hatch','taxi'];
for(const held of kinds){
 const s=south.len-g.entryStopLine(south,north,VehicleGeometry.size(held).l);
 const p=Drivers.place({kind:held,e:south,next:north,lane:0,off:g.laneOffset(south,0,held).off,s});
 for(const kind of kinds)for(let lane=0;lane<east.lanes;lane++){
  sweep(east,west,kind,lane,(q,i)=>assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,held,p,.015),
    kind+' lane '+lane+' vs waiting '+held+' at '+i));
 }
}
// Reverse the arrival order. A westbound queue must leave room
// for the same northbound crossing, including the exit blend.
for(const held of kinds)for(let lane=0;lane<east.lanes;lane++){
 const s=east.len-g.entryStopLine(east,west,VehicleGeometry.size(held).l);
 const p=Drivers.place({kind:held,e:east,next:west,lane,off:g.laneOffset(east,lane,held).off,s});
 for(const kind of kinds)sweep(south,north,kind,0,(q,i)=>
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,held,p,.015),kind+' against '+held+' lane '+lane+' at '+i));
}
const r=Drivers.__busRoutes().find(r=>r.id==='5:shape:1sbki07').returnPath;
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node===south.b);
const b={r,kind:r.kind,s:ev.s-.85,dir:1,v:.56,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
Drivers.buses.push(b);Drivers.__indexVehicles();
const car={kind:'police',e:south,next:north,distance:0};
assert(Drivers.__claimJunction(car,south.b,1));
for(let i=0;i<30;i++)Drivers.__tickOfflineBus(.05,null);
const held=Drivers.placeBus(b);
assert.equal(b.waitReason,'junction');
for(const kind of kinds)sweep(south,north,kind,0,(p,i)=>
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,b.kind,held,.015),kind+' against trolleybus 5 at '+i));
Drivers.__releaseJunction(car);
for(let i=0;i<60;i++)Drivers.__tickOfflineBus(.05,null);
assert(b.s>ev.s,'coach failed to discharge');
`)(assert);
