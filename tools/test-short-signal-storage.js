'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const {edges,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(q=>q.id==='osm:'+id+':segment:0:forward');
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);
for(const ids of [[672180402,546580466,1429173845,951273141,404864480],[546580466,1429173845,951273141,404864480],[20275107,1341771838,256185602]]){
 const [a,...route]=ids.map(edge),stub=route.at(-2),exit=route.at(-1);
 const signal=stub.b.signal,body=VehicleGeometry.size('semi').l;
 assert(signal&&stub.len<body);
 Object.assign(c,{kind:'semi',e:a,s:0,next:route[0],routeEdges:route.slice(),goal:exit.b,
  lane:0,off:laneOffset(a,0,'semi').off,chosen:true,prev:null,v:.64,speed:.6,stuck:0});
 Drivers.__indexVehicles();
 let red=0;
 while(!Drivers.phase(signal,stub.dx,stub.dy,red).red)red+=.1;
 const tick=t=>Drivers.update(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 for(let i=0;i<100;i++)tick(red);
 assert(c.e===a&&c.s>0&&a.len-c.s>body&&c.waitReason==='signal','queue intruded on '+stub.id);
 assert(!Drivers.__junctionHeld(c,a.b)&&!Drivers.__junctionHeld(c,stub.b));
 for(let i=0;i<480&&c.e!==exit;i++)tick(red+i*.05);
 assert(c.e===exit&&!c.retiring,'failed to clear '+stub.id);
 Drivers.__releaseJunction(c);
}
console.log('Short signal approaches hold before the junction and clear on green');
`)(assert);
