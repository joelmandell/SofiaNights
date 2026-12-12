'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const seed='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(seed).length,2);
new Function('assert',prefix+code.replace(seed,seed+'+5170').replace('__busRoutes:', '__tramConflict:tramConflictsMovement, __busRoutes:')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
let van,origin,coach;
for(let step=1;step<=1420;step++){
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
 if(step===800){
  coach=Drivers.buses.find(b=>b.id==='sim:bus:200:shape:1g180tn:1:0');
  assert(coach&&coach.s<47,'expected route 200 at crossing');
  const event=Drivers.__busJunctionEvents(coach.r).find(e=>e.s>47);
  const movement=Drivers.__vehicleMovement(coach,event.node,event);
  const platform={x:51.82,y:70.86,dx:Math.cos(.85),dy:Math.sin(.85),stopped:true,dwellRemaining:4};
  const conflicts=changes=>Drivers.__tramConflict(event.node,movement,{networkTrams:[{...platform,...changes}]},2.5);
  assert(!conflicts({}),'clear platform beside crossing');
  assert(conflicts({dwellRemaining:1}),'tram about to depart');
  assert(conflicts({dwellRemaining:undefined}),'unknown dwell');
  assert(conflicts({stopped:false}),'moving tram');
  assert(conflicts({x:51.24,y:70.2}),'tram blocking the lane');
 }
 if(coach){
  assert(Drivers.buses.includes(coach)&&!coach.retired);
  const p=Drivers.placeBus(coach);
  for(const t of R.networkTrams){
   if(Math.hypot(t.x-p.x,t.y-p.y)>1.2)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)}),
     'route 200 intersects tram '+t.id+' at '+g.vt);
  }
 }
 if(step===640)assert(van.distance-origin>3,'van trapped at Vasil Levski');
 if(!van||step>640)continue;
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
assert(coach.s>47.62,'route 200 trapped at Vasil Levski');
console.log('Van and route 200 cleared the tram crossing');
`)(assert);
