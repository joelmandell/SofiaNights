'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=Drivers.__busRoutes();
const out=paths.filter(r=>r.sharedEntry&&r.pts[0][0]===0&&Math.abs(r.pts[0][1]-61.467)<.01);
const back=out.map(r=>r.returnPath).filter(r=>r?.networkReturn);
assert(out.some(r=>r.num==='1')&&back.some(r=>r.num==='5'));
function sweep(r,inbound){
 const samples=[];
 let prev;
 for(let i=0;i<=420;i++){
  const s=inbound?r.len-i*.01:i*.01,p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' '+i);
  if(prev)assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.024,r.id+' jump '+i);
  if(i>=100&&i<=300)samples.push(p);
  prev=p;
 }
 return samples;
}
let checks=0;
for(const r of back){
 const inbound=sweep(r,true);
 for(const other of out){
  const departing=sweep(other,false);
  for(const a of inbound)for(const b of departing){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,a,other.kind,b,.01),r.id+' against '+other.id);
   checks++;
  }
 }
}
console.log('Praga opposing sweeps',checks);
`)(assert);
