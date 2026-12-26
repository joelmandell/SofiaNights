'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game();
Drivers.update(.001,{g,networkTrams:[],nearPeds:()=>[]});
Drivers.fleet.length=Drivers.buses.length=0;
const routes=Drivers.__busRoutes();
let checked=0;
for(const r of routes.flatMap(r=>[r,r.returnPath])){
 if(!r?.returnPath||r.throughReturn)continue;
 const [x,y]=r.pts.at(-1);
 if(Math.min(x,y,GRID-x,GRID-y)>=.02)continue;
 const scene={g,nearPeds:()=>[],networkTrams:[]};
 const b={id:'offline',kind:r.kind,num:r.num,r,servicePath:r,dir:1,v:.56,
   s:r.len-1.10,bay:0,distance:0,stop:-1,wait:0};
 Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
 let prev=Drivers.placeBus(b),turn=false,stopped=false;
 for(let step=0;step<220&&b.r===r;step++){
   g.vt+=.05;
   Drivers.__tickOfflineBus(.05,scene);
   const p=Drivers.placeBus(b);
   if(b.wait>0)stopped=true;
   if(b.turning){
     assert(Drivers.seamTurnBlocked(b.kind,p));
     turn=true;
   }
   assert.equal(Drivers.busOpacity(b),1);
   assert(Drivers.visibleBuses.includes(b)&&Drivers.nearbyVehicles(p.x,p.y,.1).some(q=>q.actor===b));
   assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang),r.id);
   assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.04,r.id);
   assert(Math.cos(p.ang-prev.ang)>Math.cos(.105),r.id);
   prev=p;
 }
 assert.equal(stopped,r.stops.some(q=>q.s>r.len-1.10),r.id+' skipped final call');
 assert(turn&&!b.turning&&b.r===r.returnPath&&b.s===0&&!b.retired,r.id+' incomplete turn at '+b.s);
 assert(!Drivers.seamTurnBlocked(b.kind,prev));
 checked++;
}
assert.equal(checked,11);
console.log(checked+' reciprocal boundary legs clear both directions and retain final stops');
`)(assert);
