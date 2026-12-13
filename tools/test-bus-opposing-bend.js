'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const pose=(r,s)=>{
 const p=Drivers.placeBus({r,s,kind:'bus'});
 assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),r.id+' off road at '+s);
 return p;
};
for(const line of ['84','183']){
 const back=routes.find(r=>r.id===line+':shape:1wmedec').returnPath;
 const sweep=Array.from({length:351},(_,i)=>pose(back,i*.01));
 let tested=0;
 for(const path of routes){
  const e=Drivers.__busJunctionEvents(path).find(e=>e.node.x===67.63&&e.node.y===51.19&&e.dy<0);
  if(!e)continue;
  tested++;
  for(let i=0;i<=80;i++){
   const a=pose(path,e.s-VehicleGeometry.size('bus').l-.045-i*.01);
   for(const p of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',a,'bus',p,.015),
     path.id+' conflicts with '+back.id);
  }
 }
 assert.equal(tested,10);
}
`)(assert);
console.log('Opposing coach sweeps clear all ten waiting approaches');
