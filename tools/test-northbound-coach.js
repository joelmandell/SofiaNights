'use strict';
// Check each bay offset against the entire eastbound coach sweep.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const events=Drivers.__busRoutes().flatMap(r=>Drivers.__busJunctionEvents(r).filter(e=>e.node.x===24.85&&e.node.y===93.67).map(e=>({r,e})));
const north=events.filter(q=>q.e.dy<-.95),east=events.filter(q=>q.e.dx>.9);
assert(north.some(q=>q.r.num==='94')&&north.some(q=>q.r.num==='N2'));
assert(east.some(q=>q.r.num==='204'));
const at=(r,s,bay)=>Drivers.placeBus({r,s,bay,dir:1,kind:r.kind});
let checked=0;
for(const {r,e} of north)for(const bay of [0,.5,1]){
 const line=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=at(r,line,bay);
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const other of east)for(let i=-100;i<=100;i++){
  const q=at(other.r,other.e.s+i*.01,0);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,other.r.kind,q,.025),
    other.r.id+' clipped waiting '+r.id+' at '+i);
  checked++;
 }
}
assert(checked>=8442);
console.log('Northbound 94 and N2 stop clearance',checked);
`)(assert);
