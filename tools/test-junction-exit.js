'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
const queue=new Map(),junction='355000,291800';
let coach,van,vanStart,semi,coach72;
for(let step=1;step<=1500;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===140){
  semi=Drivers.fleet.find(c=>c.id==='car:95');
  coach72=Drivers.buses.find(b=>b.id==='sim:bus:72:shape:1m2g6f7:0:0');
  assert(semi&&coach72&&semi.e.id==='osm:23129609:segment:0:forward');
 }
 if(step>=140&&step<=580){
  assert(Drivers.fleet.includes(semi)&&!coach72.retired);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(semi.kind,Drivers.place(semi),coach72.kind,Drivers.placeBus(coach72)),
    'semi obstructed route 72 at '+g.vt);
  if(step===240)assert(!semi.junctions?.has('56400,905900'),'trailer still holds upstream signal');
  if(step===580)assert(coach72.s>9,'route 72 failed to clear the second light');
 }
 if(step===800)assert(Drivers.fleet.includes(semi)&&semi.e.id!=='osm:23129609:segment:0:forward','semi never resumed');
 if(step===900){
  coach=Drivers.buses.find(b=>b.id==='sim:bus:11:shape:54v30m:0:0');
  van=Drivers.fleet.find(c=>c.id==='car:47');
  assert(coach&&van&&coach.s<25.78,'missing route 11 approach');
  vanStart=van.distance;
 }
 if(coach&&!coach.retired&&Drivers.fleet.includes(van)){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,Drivers.placeBus(coach),van.kind,Drivers.place(van)),
    'route 11 clipped van at '+g.vt);
 }
 if(step===800){
  for(const id of ['car:41','car:10']){
   const car=Drivers.fleet.find(c=>c.id===id);
   assert(car,'missing queued vehicle '+id);
   queue.set(car,car.distance);
  }
  const leader=Drivers.buses.find(b=>b.id==='sim:bus:N2:shape:9rgxig:1:0');
  assert(leader&&leader.s>112,'N2 trapped by following truck');
 }
}
assert(Drivers.fleet.includes(van)&&van.distance>vanStart+1,'van failed to resume after route 11');
assert(coach.s>=coach.r.len-1e-6&&!coach.recoveryReason,'route 11 failed to clear the adjacent signal and reach the edge');
for(const [car,distance] of queue){
 assert(Drivers.fleet.includes(car),car.id+' removed from traffic');
 assert(!car.junctions?.has(junction),car.id+' held upstream crossing');
 assert(car.distance-distance>5,car.id+' remained in junction queue');
}
console.log('N2 and following vehicles cleared the paired junctions');
`)(assert);
