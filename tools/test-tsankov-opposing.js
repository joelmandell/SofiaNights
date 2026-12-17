'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='20210186'&&e.direction==='reverse');
const next=e.b.out.find(n=>n.sourceWayId==='603512964');
assert.equal(next.direction,'reverse');
const poses=[];
for(const short of [true,false]){
 const path=Trams.__fleet().find(t=>t.route.id==='TM23'&&!!t.path.uasg.short===short).path;
 const u=path.uasg;
 for(let d=-10;d<-4;d+=.01){
  const q=Trams.__pointAt(path,u.origin+d*u.sign,-u.sign);
  if((q.dx*e.dx+q.dy*e.dy)*u.sign>.7)poses.push({...q,ang:Math.atan2(q.dy,q.dx)});
 }
}
assert(poses.length>800);
for(const kind of ['semi','sedan','police','van','taxi','hatch'])for(let lane=0;lane<e.lanes;lane++){
 const {off}=g.laneOffset(e,lane,kind);
 const check=s=>{
  const p=Drivers.place({kind,e,s,lane,off,next});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  assert(!poses.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.01)),
    kind+' lane '+lane+' overlaps TM23 at '+s);
 };
 check(e.len-g.entryStopLine(e,next,VehicleGeometry.size(kind).l));
 for(let s=0;s<e.len;s+=.02)check(s);
}
`)(assert);
console.log('Tsankov stop line and approach clear opposing TM23');
