'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const west of [false,true])for(const reverse of [false,true])new Function('assert','west','reverse',prefix+code+`
const fleet=Trams.__fleet();
const a=fleet.find(t=>t.id===(west?'tram:sim:TM30:0:1':'tram:sim:TM58:0:0'));
const b=fleet.find(t=>t.id===(west?'tram:sim:TM58:1:0':'tram:sim:TM34:0:0'));
fleet.splice(0,fleet.length,...(reverse?[b,a]:[a,b]));
for(const t of fleet){
 const u=west?t.path.western:t.path.uasg;
 const at=west?(t===a?-5.25:-2.55):(t===a?-6.5:-4);
 Object.assign(t,{s:u.origin+u.sign*at,dir:u.sign,dwell:t===b?(west?0:12):0,speed:.4,parked:false,finishing:false,westernArrival:null,uasgArrival:null});
}
let waited=false;
for(let i=1;i<=900;i++){
 Trams.update(.05);
 const ps=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert.equal(ps.length,2);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',ps[0],'tram',ps[1],.02),
   (west?'Botev':'UASG')+' contact at step '+i);
 waited||=ps.some(p=>p.clearanceReason==='rail-queue');
}
assert(waited,'follower must yield');
for(const t of fleet){
 const u=west?t.path.western:t.path.uasg;
 assert((t.s-u.origin)*u.sign>0,'both trams must pass the merge');
}
`)(assert,west,reverse);
