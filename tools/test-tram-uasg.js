'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const paths=Trams.routes.find(r=>r.id==='TM23').paths;
const fleet=Trams.__fleet(),through=fleet.find(t=>t.path===paths[0]),short=fleet.find(t=>t.path===paths[1]);
const pair=['TM24','TM40'].map(id=>fleet.find(t=>t.route.id===id&&t.path===t.route.paths[1]));
for(const reverse of [false,true]){
 const [incoming,returning]=pair;
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 Object.assign(incoming,{s:incoming.path.len-8.6,dir:1,dwell:0,uasgArrival:null});
 Object.assign(returning,{s:returning.path.len-2,dir:-1,dwell:0,uasgArrival:null});
 let waited=false;
 for(let i=0;i<1400;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'TM24/TM40 approach '+i);
  if(incoming.clearanceBlocked&&incoming.dir===1)waited=true;
 }
 assert(waited&&incoming.dir===-1&&returning.s<returning.path.len-9,'both services must clear the approach');
}
fleet.splice(0,fleet.length,short,through);
assert(through.path.uasg&&short.path.uasg);
Object.assign(short,{s:short.path.len-.6,dir:1,dwell:0});
Object.assign(through,{s:through.path.uasg.origin-3.5,dir:1,dwell:0});
let held=false;
for(let i=0;i<1200;i++){
 Trams.update(.05);
 const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'UASG cab change '+i);
 held||=through.clearanceBlocked;
}
assert(held&&short.dir===-1&&through.s>through.path.uasg.origin+2,'through service must wait and resume');
`)(assert);
console.log('UASG approach, cab change and release passed');
