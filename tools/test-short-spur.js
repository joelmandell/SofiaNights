'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const marker='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(marker).length,2);
new Function('assert',prefix+code.replace(marker,marker+'+5170')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Trams.fit(0,GRID);
let car,coach,startCar,startBus;
for(let step=1;step<=400;step++){
  Trams.update(.05);
  R.networkTrams=Trams.list();
  g.vt=step*.05;
  Drivers.update(.05,R);
  if(step===80){
    car=Drivers.fleet.find(c=>c.id==='car:31');
    coach=Drivers.buses.find(b=>b.id==='sim:bus:N3:shape:xf4imf:1:0');
    assert.equal(car.e.id,'osm:511717872:segment:0:forward');
    startCar=car.distance;startBus=coach.s;
  }
  if(step<80)continue;
  assert(!Drivers.__vehicleFootprintsOverlap(car.kind,Drivers.place(car),coach.kind,Drivers.placeBus(coach)),
    'N3 and following car intersect at '+g.vt);
}
assert(Drivers.fleet.includes(car)&&!car.retiring,'car removed');
assert(Drivers.visibleBuses.includes(coach),'N3 removed');
assert(car.distance-startCar>4,'following driver trapped in short spur');
assert(coach.s-startBus>5,'N3 failed to clear the next junction');
assert(!car.junctions?.has('245700,308400'));
`)(assert);
console.log('N3 and its following driver clear the short spur without intersecting');
