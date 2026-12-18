'use strict';
// An opposing trolleybus waiting on the projected line can obstruct
// the turn even when its centre is outside the signal reservation.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='reverse');
const e=edge(951268898),exit=edge(1183712813);
const R={g:{vt:320},nearPeds:()=>[],networkTrams:[]};
for(const [kind,id] of [['sedan','2:shape:c9niww'],['police','3:shape:1740t4b']]){
 const r=Drivers.__busRoutes().find(r=>r.id===id);
 const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
 const b={r,kind:r.kind,s:ev.s-VehicleGeometry.size(r.kind).l-.045,dir:1,bay:0,distance:0};
 const body=VehicleGeometry.size(kind).l,remain=g.entryStopLine(e,exit,body);
 const car={kind,e,next:exit,s:e.len-remain,lane:0,off:g.laneOffset(e,0,kind).off,
   v:.55,speed:.5,distance:0,stuck:0,junctions:new Set()};
 const request=()=>Drivers.__reserveVehicleCrossing(car,e.b,remain,body,R);
 Drivers.__indexVehicles();
 Drivers.__moveIndexedVehicle(b,'bus',Drivers.placeBus(b));
 assert(!request(),'crossed the waiting trolleybus nose on '+id);
 assert(!Drivers.__junctionHeld(car,e.b));
 b.s-=.4;
 Drivers.__moveIndexedVehicle(b,'bus',Drivers.placeBus(b));
 assert(request(),'clear turn blocked on '+id);
 Drivers.__releaseJunction(car);
}
`)(assert);
// A westbound police car turns right while the trolleybus follows.
// Once their headings differ, the normal following gap no longer applies.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='951268078'&&e.direction==='forward');
const exit=e.b.out.find(q=>q.sourceWayId==='1183712813');
const car={kind:'police',e:exit,prev:e,prevOff:g.laneOffset(e,0,'police').off,
 next:exit.b.out[0],s:.28,off:g.laneOffset(exit,0,'police').off,lane:0,distance:0};
const r=Drivers.__busRoutes().find(r=>r.id==='3:shape:1740t4b');
const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===e.b.x&&q.node.y===e.b.y);
const b={r,kind:r.kind,s:ev.s-.78,dir:1,v:.56,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
Drivers.buses.push(b);Drivers.__indexVehicles();
assert(Drivers.__claimJunction(car,e.b,.55));
const R={g:{vt:161.8},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<20;i++)Drivers.__tickOfflineBus(.05,R);
assert.equal(b.waitReason,'junction');
const held=Drivers.placeBus(b);
for(let i=0;i<=65;i++){
 car.s=i/100;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,Drivers.place(car),r.kind,held,.02),'coach swept exit at '+i);
}
const before=b.s;
Drivers.__releaseJunction(car);
for(let i=0;i<20;i++)Drivers.__tickOfflineBus(.05,R);
assert(b.s>before+.1,'trolleybus failed to resume');
`)(assert);
