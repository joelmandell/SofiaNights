'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
// This controlled fixture retains only the test car and explicit crossing car.
// Background demand can otherwise introduce an unrelated vehicle into the queue.
Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='672185579'&&e.direction==='forward');
const types=['semi','van','sedan','police','hatch','taxi'];
const n=arm.b;
let checks=0;
const template={...Drivers.fleet[0]};
Drivers.fleet.splice(1);
Drivers.buses.length=0;
for(const a of n.incoming.filter(a=>a.lanes===2)){
 const waiting=[];
 for(const kind of types)for(let lane=0;lane<a.lanes;lane++){
  const next=n.out.find(q=>q.dx*a.dx+q.dy*a.dy>.95);
  Drivers.__releaseJunction(Drivers.fleet[0]);
  const car=Drivers.fleet[0]={...template,junctions:new Set()};
  Object.assign(car,{kind,e:a,next,prev:null,parking:null,chosen:true,routeEdges:[next],s:.01,
   lane,off:g.laneOffset(a,lane,kind).off,v:.56,speed:.45,stuck:0,distance:0,queueEdge:null});
  const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
  while(R.g.vt<16&&!Drivers.phase(n.signal,a.dx,a.dy,R.g.vt).red)R.g.vt+=.1;
  const side=n.incoming.find(q=>q.sourceWayId==='1315643035');
  const cross={...template,id:'cross',kind:'taxi',e:side,s:.1,next,chosen:true,prev:null,parking:null,
   lane:0,off:g.laneOffset(side,0,'taxi').off,v:.001,speed:.001,junctions:new Set(),routeEdges:[next]};
  Drivers.fleet.push(cross);
  Drivers.__indexVehicles();
  for(let i=0;i<60;i++)Drivers.update(.05,R);
  assert.equal(Drivers.fleet.length,2);
  assert(car.e===a&&car.waitReason==='signal'&&car.s>.01,[a.sourceWayId,kind,lane,car.s,car.waitReason,car.e.sourceWayId].join(' '));
  Drivers.__releaseJunction(cross);
  Drivers.fleet.splice(Drivers.fleet.indexOf(cross),1);
  Drivers.__indexVehicles();
  waiting.push({kind,p:Drivers.place(car)});
  for(let i=0;i<600&&car.e===a;i++){
   R.g.vt+=.05;Drivers.update(.05,R);
  }
  assert.equal(Drivers.fleet.length,1);
  assert(car.e.a===n&&g.legalTurn(a,car.e,kind),[kind,lane,a.sourceWayId,car.s,car.waitReason,car.e.sourceWayId,Drivers.fleet.includes(car),car.next?.sourceWayId].join(' '));
 }
 for(const e of n.incoming.filter(q=>q.lanes===1))for(const next of n.out){
  if(next.b===a.a)continue;
  for(const kind of types){
   if(!g.legalTurn(e,next,kind))continue;
   const off=g.laneOffset(e,0,kind).off;
   for(let i=-60;i<=60;i++){
    const p=Drivers.place(i<0?{kind,e,next,s:e.len+i*.01,lane:0,off}:
     {kind,e:next,prev:e,prevOff:off,s:i*.01,lane:0,off:g.laneOffset(next,0,kind).off});
    for(const w of waiting){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.01),[a.sourceWayId,e.sourceWayId,next.sourceWayId,kind,w.kind,i].join(' '));
     checks++;
    }
   }
  }
 }
}
assert(checks>10000);
console.log('Diagonal signal queue clearance',checks);
`)(assert);

// A van arriving after red must still have room for the turn from Gurko.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),arm=g.edges.find(e=>e.sourceWayId==='672185579'&&e.direction==='forward');
const side=arm.b.incoming.find(e=>e.sourceWayId==='1315643035');
const exit=arm.b.out.find(e=>e.sourceWayId==='454967846');
const car=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
while(R.g.vt<16&&!Drivers.phase(arm.b.signal,arm.dx,arm.dy,R.g.vt).red)R.g.vt+=.1;
Object.assign(car,{e:arm,kind:'sedan',s:.01,v:.72,speed:.72,lane:1,off:g.laneOffset(arm,1,'sedan').off,
 next:side.twin,routeEdges:[side.twin],chosen:true,prev:null,parking:null,distance:0,stuck:0,junctions:new Set()});
Drivers.__indexVehicles();
for(let i=0;i<60;i++)Drivers.update(.05,R);
assert.equal(car.waitReason,'signal');
assert(car.s>.5);
const waiting=Drivers.place(car),off=g.laneOffset(side,0,'van').off;
for(let i=-50;i<=50;i++){
 const turn=Drivers.place(i<0?{kind:'van',e:side,next:exit,s:side.len+i*.01,lane:0,off}:
  {kind:'van',prev:side,prevOff:off,e:exit,s:i*.01,lane:0,off:g.laneOffset(exit,0,'van').off});
 assert(!VehicleGeometry.vehicleFootprintsOverlap('sedan',waiting,'van',turn,.01),'late Gurko arrival '+i);
}
`)(assert);
