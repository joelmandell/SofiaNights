'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
const queue=new Map(),junction='355000,291800';
for(let step=1;step<=1500;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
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
for(const [car,distance] of queue){
 assert(Drivers.fleet.includes(car),car.id+' removed from traffic');
 assert(!car.junctions?.has(junction),car.id+' held upstream crossing');
 assert(car.distance-distance>5,car.id+' remained in junction queue');
}
console.log('N2 and following vehicles cleared the paired junctions');
`)(assert);
