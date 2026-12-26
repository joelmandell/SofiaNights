'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const track=Trams.__fleet().find(t=>t.route.id==='TM33'&&t.path.uasg&&!t.path.uasg.short).path;
const roads=g.edges.filter(e=>e.sourceWayId==='96399109');
assert.equal(roads.length,2);
// The wider road at the boundary must not reserve either free plot
// farther upstream in an existing city.
for(const x of [56,58])assert(!StreetGeometry.overlaps(x,89));
for(const e of roads){
 const dir=e.direction==='forward'?-1:1;
 const poses=[];
 for(let s=0;s<track.len;s+=.02){
  const q=Trams.__pointAt(track,s,dir);
  if(q.y<88||q.x>60)continue;
  assert((e.dx*q.dx+e.dy*q.dy)*dir<-.95);
  poses.push({...q,ang:Math.atan2(q.dy,q.dx)});
 }
 assert(poses.length>300);
 for(const kind of ['semi','van','police','taxi','sedan','hatch']){
  const off=g.laneOffset(e,0,kind).off;
  let checks=0;
  for(let s=0;s<e.len;s+=.04){
   const p=Drivers.place({e,kind,s,lane:0,off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   // Inside the UASG taper the two tracks converge. That movement
   // needs a separate time reservation, not parallel passing clearance.
   if(p.y<89)continue;
   for(const q of poses)if(Math.abs(p.y-q.y)<1.25){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01),
      kind+' vs opposing TM33 at '+p.y+' '+e.direction);
    checks++;
   }
  }
  assert(checks>10000);
 }
}
`)(assert);
console.log('Smirnenski through lanes clear opposing TM33 in both directions');
