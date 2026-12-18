'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const e=edge(676835085,'reverse'),next=edge(908498529,'reverse');
assert.equal(e.b,next.a);
const path=Trams.routes.find(r=>r.id==='TM58').paths.find(p=>p.uasg?.short);
for(const kind of ['taxi','hatch','sedan','police','van','semi']){
 const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
 const p=Drivers.place({kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const dir of [-1,1])for(let i=0;i<=200;i++){
  const t=Trams.__pointAt(path,path.len-i*.01,dir);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.005),
   kind+' nose overlaps UASG turnback at '+i+' direction '+dir);
 }
}
`)(assert);
