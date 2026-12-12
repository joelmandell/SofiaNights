'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const seed='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(seed).length,2);
new Function('assert',prefix+code.replace(seed,seed+'+5170')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
let van,origin;
for(let step=1;step<=640;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===140){
  van=Drivers.fleet.find(c=>c.id==='car:20');
  assert.equal(van.e.id,'osm:43699756:segment:0:forward');
  assert.equal(van.waitReason,'signal');
  origin=van.distance;
 }
 if(!van)continue;
 assert(Drivers.fleet.includes(van)&&!van.retired,'crossing van disappeared');
 const p=Drivers.place(van);
 if(Math.hypot(p.x-50.97,p.y-70.1)<1.1){
  for(const t of R.networkTrams){
   if(Math.hypot(t.x-p.x,t.y-p.y)>1.2)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(van.kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)}),
     'van intersects tram '+t.id+' at '+g.vt);
  }
 }
}
assert(van.distance-origin>3,'van trapped at Vasil Levski');
console.log('Van cleared the tram crossing and downstream signals',van.distance-origin);
`)(assert);
