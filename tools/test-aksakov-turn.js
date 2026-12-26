'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const e=edge(451756746,'reverse'),next=edge(953078700,'reverse'),approach=edge(953078700),exit=edge(20316164);
assert.equal(approach.b,exit.a);
const kinds=['hatch','sedan','police','taxi','van','semi'];
const poses=[];
for(const kind of kinds){
 const off=g.laneOffset(approach,0,kind).off,post=g.laneOffset(exit,0,kind);
 let prev;
 for(let i=-120;i<=120;i++){
  const d=i*.005;
  const p=Drivers.place(d<0?{kind,e:approach,next:exit,s:approach.len+d,lane:0,off}:
    {kind,e:exit,prev:approach,prevOff:off,s:d,lane:post.idx,off:post.off});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+" off road at "+d);
  if(prev){
   const dx=p.x-prev.x,dy=p.y-prev.y;
   assert(dx*Math.cos(p.ang)+dy*Math.sin(p.ang)>0,kind+' reversed at '+d);
   assert(Math.hypot(dx,dy)<.009,kind+' jumped at '+d);
   assert(Math.cos(p.ang-prev.ang)>Math.cos(.04),kind+' snapped at '+d);
  }
  prev=p;
  poses.push({kind,p,d});
 }
}
for(const lane of [0,1])for(const kind of kinds){
 const body=VehicleGeometry.size(kind).l,off=g.laneOffset(e,lane,kind).off;
 const p=Drivers.place({kind,e,next,s:e.len-g.entryStopLine(e,next,body),lane,off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),kind+' queue off road');
 for(const q of poses){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.01),
    kind+' waiting in lane '+lane+' conflicts with '+q.kind+' turning at '+q.d);
 }
}
// A left-turn driver still waiting for admission must leave the
// opposing through movement clear, including the rear of a trailer.
const gap=byEdge=>g.aksakovQueueGap(approach,exit,byEdge);
const incoming=new Map([[e,[{next,s:e.len-1}]]]);
const passing=new Map([[next,[{s:.4}]]]);
assert.equal(gap(new Map()),0);
assert.equal(gap(new Map([[next,[{s:2}]]])),0);
assert.equal(g.aksakovQueueGap(approach,edge(451756746),incoming),0);
assert(gap(incoming)>0);
assert.equal(gap(passing),gap(incoming));
for(const kind of kinds){
 const off=g.laneOffset(approach,0,kind).off;
 const line=VehicleGeometry.size(kind).l+gap(incoming);
 const waiting=Drivers.place({kind,e:approach,next:exit,s:approach.len-line,lane:0,off});
 for(const other of kinds)for(const lane of [0,1]){
  const prevOff=g.laneOffset(e,lane,other).off,post=g.laneOffset(next,lane,other);
  for(let i=-150;i<=200;i++){
   const d=i*.005;
   const p=Drivers.place(d<0?{kind:other,e,next,s:e.len+d,lane,off:prevOff}:
     {kind:other,e:next,prev:e,prevOff,s:d,lane:post.idx,off:post.off});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,other,p,.01),
     kind+' waiting to turn vs '+other+' at '+d);
  }
 }
}
`)(assert);
console.log('Aksakov left turns clear both Rakovski queues');

// Seed 42, morning rush. The left-turn driver arrives on red with an
// empty opposing approach. The through driver arrives six seconds later.
// Check both fleet orders so either driver can take the first green.
for(const first of [true,false]){
  new Function('assert','first',prefix+code+`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.fleet.splice(0);Drivers.buses.splice(0);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),edge=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const arm=edge(451756746,'reverse'),through=edge(953078700,'reverse'),approach=edge(953078700),exit=edge(20316164);
const actor=(id,e,next,kind,s,lane=0)=>({id,kind,e,next,s,off:graph.laneOffset(e,lane,kind).off,lane,
  v:.6,speed:.6,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const van=actor('car:53',approach,exit,'van',approach.len-1.14);
const sedan=actor('car:0',arm,through,'sedan',arm.len-1.12);
Drivers.fleet.push(van);Drivers.__indexVehicles();
let ready=false,passed=false;
for(let i=0;i<320;i++){
  g.vt=17.4+i*.05;
  if(i===110){
    if(first)Drivers.fleet.unshift(sedan);else Drivers.fleet.push(sedan);
    Drivers.__indexVehicles();
  }
  Drivers.update(.05,R);
  if(i===90){
    ready=van.waitReason==='signal'&&van.stuck>0;
    assert(approach.len-van.s>=VehicleGeometry.size(van.kind).l+graph.aksakovQueueGap(
      approach,exit,new Map([[arm,[sedan]]]))-1e-6,'van entered turn before the oncoming driver was visible');
  }
  if(i<110)continue;
  assert(!Drivers.__vehicleFootprintsOverlap(van.kind,Drivers.place(van),sedan.kind,Drivers.place(sedan),.01));
  assert(!van.retiring&&!sedan.retiring&&Drivers.fleet.includes(van)&&Drivers.fleet.includes(sedan));
  if(van.e===exit&&van.s>.6&&sedan.e===through&&sedan.s>.6){passed=true;break;}
}
assert(ready&&passed,'late approach at Aksakov prevented opposing traffic from clearing one signal cycle');
`)(assert,first);
}
