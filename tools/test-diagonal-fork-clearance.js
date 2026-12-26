'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),types=['semi','van','sedan','police','taxi','hatch'];
// Seed 8099, car 79 waits while trailer 126 turns toward the tram junction.
const [arm,inId,outId,exitId]=['946378366','255117119','255117114','255117119'];
const e=g.edges.find(e=>e.sourceWayId===arm&&e.direction==='forward');
const entry=e.b.incoming.find(a=>a.sourceWayId===inId),out=e.b.out.find(a=>a.sourceWayId===outId),exit=e.b.out.find(a=>a.sourceWayId===exitId);
const sweeps=[];
for(const kind of types){
 const off=g.laneOffset(entry,0,kind).off,l=g.laneOffset(out,0,kind);
 for(let i=-85;i<=Math.min(100,out.len*100);i++){
  const p=Drivers.place(i<0?{kind,e:entry,next:out,lane:0,off,s:entry.len+i*.01}:
   {kind,e:out,prev:entry,prevOff:off,lane:l.idx,off:l.off,s:i*.01});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  sweeps.push({kind,p});
 }
}
for(const kind of types){
 const off=g.laneOffset(e,0,kind).off,body=VehicleGeometry.size(kind).l;
 const line=g.entryStopLine(e,exit,body);
 assert(line<e.len);
 const q=Drivers.place({kind,e,next:exit,off,lane:0,s:e.len-line});
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 for(const a of sweeps)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,a.kind,a.p,.015),
  arm+' waiting '+kind+' clipped by '+a.kind);
}


// The return movement must also clear the whole opposing queue.
for(const kind of types){
 const prevOff=g.laneOffset(e,0,kind).off,off=g.laneOffset(exit,0,kind).off;
 const poses=[];
 for(let i=-60;i<=130;i++){
  const p=Drivers.place(i<0?{kind,e,next:exit,off:prevOff,lane:0,s:e.len+i*.01}:
    {kind,e:exit,prev:e,prevOff,off,lane:0,s:i*.01});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  poses.push(p);
 }

 for(const other of types){
  const lane=g.laneOffset(entry,0,other).off;
  for(let i=0;i<100;i++){
   const q=Drivers.place({kind:other,e:entry,next:out,lane:0,off:lane,s:entry.len-g.entryStopLine(entry,out,VehicleGeometry.size(other).l)-i*.01});
   assert(VehicleGeometry.roadClear(other,q.x,q.y,q.ang));
   assert(!poses.some(p=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,other,q,.015)),
    kind+' passing '+other+' at queue offset '+i);
  }
 }
}
`)(assert);

// A trip ending on the connector must check TM55 before the driver
// selects the following trip. Preserve the existing trip in the process.
new Function('assert',prefix+code.replace('__busRoutes:', '__merge:tramMergeBusy, __busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='255117114');
const e=link.a.incoming.find(q=>q.sourceWayId==='255117119');
const car={id:'car:19',kind:'hatch',e,next:link,routeEdges:[link],v:.481};
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM55:1:1');
let nearest=Infinity;
for(let s=0;s<tram.path.len;s+=.005){
 const q=Trams.__pointAt(tram.path,s,1),d=Math.hypot(q.x-12.38,q.y-75.31);
 if(d<nearest){
  nearest=d;
  Object.assign(tram,{s,dir:q.dx>0?1:-1,dwell:0,speed:.45,parked:false});
 }
}
assert(nearest<.03);
const scene=()=>({networkTrams:Trams.list().filter(t=>t.id===tram.id)});
assert(Drivers.__merge(car,scene(),.595),'TM55 can arrive before the next trip clears');
assert.deepEqual(car.routeEdges,[link]);
// The west exit shares the platform. Only a known southbound trip can
// pass a stationary tram while its remaining dwell exceeds crossing time.
const south=link.b.out.find(e=>e.sourceWayId==='946378368');
car.routeEdges=[link,south];
tram.dwell=20;
assert(!Drivers.__merge(car,scene(),.595),'long dwell permits crossing');
tram.dwell=.15;
assert(Drivers.__merge(car,scene(),.595),'imminent departure must be considered');
assert.deepEqual(car.routeEdges,[link,south]);
`)(assert);
