'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest();
const arm=g.edges.find(q=>q.sourceWayId==='672349357'),link=arm.b.incoming.find(e=>e!==arm),prev=link.a.incoming.find(e=>e.sourceWayId==='96644678');
const next=arm.b.out.find(e=>e.sourceWayId==='546579783');
const [c,b]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.splice(0);
Object.assign(b,{kind:'semi',e:arm,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:arm.len-1.0,
 lane:0,off:g.laneOffset(arm,0,'semi').off,v:.56,speed:.45,stuck:0,distance:0});
Object.assign(c,{kind:'semi',e:prev,next:link,prev:null,parking:null,chosen:true,routeEdges:[link,next],s:prev.len-.50,
  lane:0,off:g.laneOffset(prev,0,'semi').off,v:.57,speed:.55,stuck:0,distance:0});
Drivers.__indexVehicles();
const R={g:{vt:1},nearPeds:()=>[],networkTrams:[]};

for(let i=0;i<120;i++){
 R.g.vt+=.05;
 Drivers.update(.05,R);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.place(b),0),
   'westbound trailer collision at step '+i);
}
assert(c.e===next&&b.e===next&&c.s>b.s,'both trailers must complete the merge in order');
`)(assert);
