'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('    build, update, seed, phase,','    __linkRoom:shortLinkRoom, build, update, seed, phase,')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672349357');
const next=e.b.out.find(q=>q.sourceWayId==='546579788');
const exit=next.b.out.find(q=>q.sourceWayId==='673170247');
const [car]=Drivers.fleet;Drivers.fleet.splice(1);Drivers.buses.length=0;
const body=VehicleGeometry.size('semi').l,remain=body+.66;
Object.assign(car,{kind:'semi',e,next,prev:null,parking:null,chosen:true,routeEdges:[next,exit],s:e.len-remain,
 lane:0,off:g.laneOffset(e,0,'semi').off,v:.66,speed:.66,stuck:0,distance:0});
Drivers.__indexVehicles();
let clear=0;
for(let i=0;i<320;i++){
 const t=i*.05,R={g:{vt:t},nearPeds:()=>[],networkTrams:[]};
 if(!Drivers.phase(next.b.signal,next.dx,next.dy,t).green)continue;
 const room=Drivers.__linkRoom(car,remain,body,t,R,.25,.05);
 assert(room<=.010001,'trailer entered blocked link at '+t);
 if(Drivers.__linkRoom(car,remain,body,t,R,Infinity,.05)>.01+1e-6)clear++;
 Drivers.__releaseJunction(car);
}
assert(clear>0,'empty link must admit trailers on green');
console.log('Levski trailer queue and release',clear);
`)(assert);
