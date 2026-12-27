#!/usr/bin/env node
'use strict';
// Seed 0 calendar at 81.85 s. A hatch pulling out on Vitosha swung
// across the centreline. The oncoming van and hatch stopped nose to
// nose, each requiring the other to reverse before it could move.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const fixture=code.replace('__busRoutes:', '__clock:()=>clock, __busRoutes:');
new Function('assert',prefix+fixture+`
const g=new Game(),scene={g,peds:[],networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,scene);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;
const graph=Drivers.__roundTest(),bays=Drivers.parkingBays;
const off=(e,k)=>graph.laneOffset(e,0,k).off;
const oncoming=['sedan','police','taxi','hatch','van','semi'];
const same=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.ang-q.ang)<1e-8;
let checks=0,steps=0;
for(const bay of bays){
 const {e,entry,exit,center}=bay;
 const theta=Math.atan2(e.dy,e.dx);
 for(const kind of bay.loading?['van']:['sedan','hatch','taxi']){
  const car={kind,e,lane:0,off:off(e,kind)};
  const pose=s=>Drivers.place({...car,s,parking:{bay}});
  assert(same(pose(entry),Drivers.place({...car,s:entry})),'jump into bay '+e.id);
  assert(same(pose(exit),Drivers.place({...car,s:exit})),'jump out of bay '+e.id);
  const mid=pose(center);
  assert(Math.hypot(mid.x-bay.x,mid.y-bay.y,mid.ang-theta)<1e-7,'wrong bay centre');
  const dim=VehicleGeometry.size(kind);
  for(let i=0;i<=200;i++){
   const s=entry+(exit-entry)*i/200,p=pose(s);
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   const along=Math.abs(Math.sin(p.ang-theta)),across=Math.abs(Math.cos(p.ang-theta));
   const reach=dim.l*along+dim.w*across;
   const shift=(p.y-e.a.y)*e.dx-(p.x-e.a.x)*e.dy;
   assert(shift-reach>=.0049,kind+' crossed centreline at '+i+' on '+e.id);
   assert(shift+reach<=StreetGeometry.width(e.road)/2+1e-8,kind+' crossed kerb at '+i);
   for(const other of oncoming){
    const opp=e.twin;
    const q=Drivers.place({e:opp,s:e.len-s,kind:other,lane:0,off:off(opp,other)});
    assert(!Drivers.__vehicleFootprintsOverlap(kind,p,other,q,.006),kind+' blocked '+other+' at '+i);
    checks++;
   }
  }
 }
}
// Time the approaching van from the actual dwell end. Its normal
// through speed takes it past the bay as the hatch pulls out.
const bay=bays.find(b=>!b.loading&&b.e.id==='osm:255117119:segment:0:forward');
const e=bay.e;
const driver=(id,e,kind,s,v)=>({id,e,kind,s,v,speed:v,lane:0,off:off(e,kind),seed:4,distance:0,stuck:0,
 next:e.b.out.find(q=>q!==e.twin),chosen:true,junctions:new Set(),nextParkingAt:Infinity});
const car=driver('leaving',e,'hatch',bay.entry,.6386603678);
Drivers.fleet.push(car);Drivers.__indexVehicles();
assert(Drivers.__startParking(car,bay,scene));
for(let i=0;i<80&&car.parking.phase==='entering';i++)Drivers.update(.05,scene);
assert.equal(car.parking.phase,'parked');
const van=driver('opposing',e.twin,'van',0,.72205521);
while(car.parking.until-Drivers.__clock()>2)Drivers.update(.05,scene);
van.s=e.len-bay.center-1.42-van.v*(car.parking.until-Drivers.__clock());
assert(van.s>0);
Drivers.fleet.push(van);Drivers.__indexVehicles();
let merged=false,passed=false;
for(let i=0;i<160;i++){
 const prev=Drivers.place(car);
 Drivers.update(.05,scene);steps++;
 const p=Drivers.place(car);
 assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.045,'car jumped');
 assert(Math.abs(p.ang-prev.ang)<.12,'car snapped');
 merged||=car.parking?.phase==='leaving';
 assert(!Drivers.__vehicleFootprintsOverlap(car.kind,p,van.kind,Drivers.place(van),.006));
 if(!car.parking&&!bay.driver&&car.s>bay.exit+.4&&van.s>e.len-bay.center+.25){passed=true;break;}
}
assert(merged&&passed&&!car.retiring&&!van.retiring,'pull-out failed to clear');
assert(bays.length>=8&&checks>24000);
console.log('Parking clearance',{bays:bays.length,checks,steps});
`)(assert);
