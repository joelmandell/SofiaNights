'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
const fleet=Trams.__fleet();
const paths=Trams.routes.filter(r=>['20','21','22'].includes(r.num)).flatMap(r=>r.paths);
assert.equal(paths.length,6);
for(const p of paths)for(const q of paths){
 const a={...fleet[0],id:'a',path:p},b={...fleet[1],id:'b',path:q};
 fleet.splice(0,fleet.length,...(reverse?[b,a]:[a,b]));
 for(const t of fleet){
  const u=t.path.eastern;
  Object.assign(t,{s:u.origin-u.sign*(t===a?14.3:5.5),dir:t===a?u.sign:-u.sign,dwell:0,
   speed:.43,parked:false,finishing:false,northEastArrival:null});
 }
 let waited=false;
 for(let i=0;i<1100;i++){
  Trams.update(.05);
  const [x,y]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',x,'tram',y,.02),'north bend overlap at '+i);
  waited||=a.clearanceBlocked||b.clearanceBlocked;
 }
 assert(waited);
 for(const t of fleet){
  const u=t.path.eastern,d=(t.s-u.origin)*u.sign;
  assert(t===a?d>-5.5:d< -14.3,'tram failed to leave north bend');
 }
}
`)(assert,reverse);

// A return trip on each branch meets the other just east of the market.
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
const fleet=Trams.__fleet();
const a=fleet.find(t=>t.id==='tram:sim:TM20:0:1'),b=fleet.find(t=>t.id==='tram:sim:TM22:1:1');
fleet.splice(0,fleet.length,...(reverse?[b,a]:[a,b]));
for(const t of fleet){
 const u=t.path.market;
 Object.assign(t,{s:u.origin+u.sign*(t===a?15.3:21.8),dir:t===a?u.sign:-u.sign,dwell:0,speed:.43,parked:false,finishing:false});
}
for(let i=0;i<1000;i++){
 Trams.update(.05);
 const [x,y]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',x,'tram',y,.02),'market merge overlap at '+i);
}
for(const t of fleet){
 const u=t.path.market,d=(t.s-u.origin)*u.sign;
 assert(t===a?d>21.5:d<15.6,'tram failed to clear the market merge');
}
`)(assert,reverse);
