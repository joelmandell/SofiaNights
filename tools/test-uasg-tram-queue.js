'use strict';
// In seed 1 at 278.2 s, 204 waited for green on TM23's swept
// cab path. Neither could move even with no other actor nearby.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const tr=Trams.__fleet().find(q=>q.id==='tram:sim:TM23:1:0');
const light=b=>Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===58.52&&q.node.y===78.25&&q.dx>.7&&q.dy<-.4);
const buses=['72:shape:10mx8qj','76:shape:g3iy6e','204:shape:g3iy6e','304:shape:g3iy6e','604:shape:g3iy6e']
 .map(id=>Drivers.buses.find(b=>b.r.id===id));
const poses=[];
for(let i=-200;i<=200;i++)for(const dir of [-1,1]){
 const p=Trams.__pointAt(tr.path,88.415+i*.01,dir);
 poses.push({x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
}
for(const b of buses){
 const e=light(b),body=VehicleGeometry.size(b.kind).l;
 const line=e.s-body-e.setback;
 const p=Drivers.placeBus({...b,s:line,dir:1,bay:0});
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',q,.085),
   b.r.id+' occupies the TM23 cab sweep while stopped');
}
const bus=buses[2],e=light(bus);
const line=e.s-VehicleGeometry.size(bus.kind).l-e.setback;
Drivers.buses.splice(0,Infinity,bus);Drivers.fleet.length=0;
Trams.__fleet().splice(0,Infinity,tr);
let completed=0;
for(const offset of [0,.45,1.3,2.1])for(const vt of [273,278,281,284]){
 Drivers.__releaseJunction(bus);
 Object.assign(bus,{s:line-.31,dir:1,v:.48,stopProfileSpeed:.48,wait:0,bay:0,stop:1,layover:0,retired:false});
 Object.assign(tr,{s:88.415-offset,dir:1,speed:.426,bodySign:1,dwell:0,parked:false});
 Drivers.__indexVehicles();
 const R={g:{vt},nearPeds:()=>[],networkTrams:[]};
 let green=false;
 for(let i=0;i<500;i++){
  const before=bus.s;
  Trams.update(.05);R.networkTrams=Trams.list();
  Drivers.update(.05,R);
  if(before<=line+1e-6&&bus.s>line+1e-6){
   assert(!Drivers.phase(e.sig,e.dx,e.dy,R.g.vt).red,'red light crossing');
   green=true;
  }
  R.g.vt+=.05;
  const t=R.networkTrams[0];
  assert(!VehicleGeometry.vehicleFootprintsOverlap(bus.kind,Drivers.placeBus(bus),'tram',
    {x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.01));
  if(bus.s>44&&tr.s>90)break;
 }
 assert(green&&bus.s>44&&tr.s>90&&!bus.retired,'crossing did not clear '+[offset,vt,bus.s,tr.s,bus.waitReason]);
 completed++;
}
console.log('UASG northbound queues passed',{sweeps:poses.length*buses.length,completed});
`)(require('node:assert/strict'));
