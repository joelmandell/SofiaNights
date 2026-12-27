'use strict';
// On Gurko two short segments precede the unsignalled junction with
// Shishman. The last segment alone cannot store the westbound queue.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const approach=find('osm:1314374153:segment:0:reverse'),fork=find('osm:1224868380:segment:0:reverse');
const east=find('osm:1224868379:segment:0:forward'),south=find('osm:940759213:segment:0:forward');
const exit=fork.b.out.find(e=>e.sourceWayId==='19851266');
const prev=approach.a.incoming.find(e=>e!==approach.twin),classes=['van','hatch','taxi','police','sedan','semi'];
const [t1,t2]=Drivers.fleet,scene={g:{vt:244},nearPeds:()=>[],networkTrams:[]};
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let checks=0,stops=0,releases=0;
const car=(base,kind,e,route,s,v)=>({...base,kind,e,next:route[0],routeEdges:route.slice(),goal:route.at(-1).b,
 lane:0,off:g.laneOffset(e,0,kind).off,chosen:true,prev:null,v,speed:v,stuck:0,s,distance:0,parking:null,junctions:new Set()});
const poses=[];
for(const e of [east,south])for(const next of e.b.out)for(const kind of classes){
 if(next===e.twin||!g.legalTurn(e,next,kind))continue;
 const lead=car(t2,kind,e,[next],0,.5),after=g.laneOffset(next,0,kind);
 const following=next.b.out.find(q=>q!==next.twin);
 for(let i=0;i<=200;i++){
  const t=(Math.min(.5,e.len)+Math.min(.55,next.len))*i/200-Math.min(.5,e.len);
  const p=Drivers.place(t<0?{...lead,s:e.len+t}:
    {kind,e:next,prev:e,prevOff:lead.off,s:t,lane:after.idx,off:after.off,next:following});
  poses.push({kind,p});
 }
}
for(const next of fork.b.out)for(const kind of classes){
 if(next===fork.twin||!g.legalTurn(fork,next,kind))continue;
 const blocker={distance:0};
 assert(Drivers.__claimJunction(blocker,fork.b,1));
 const q=car(t1,kind,prev,[approach,fork,next],prev.len-.3,.65);
 Drivers.fleet.push(q);Drivers.__indexVehicles();
 for(let i=0;i<60;i++){scene.g.vt+=.05;Drivers.update(.05,scene);}
 assert(q.e===approach&&q.waitReason==='junction'&&!Drivers.__junctionHeld(q,fork.b),kind+' blocked the fork '+q.e.id+' '+q.waitReason);
 const p=Drivers.place(q);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const moving of poses){
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,moving.kind,moving.p,.02),kind+' hit '+moving.kind);
  checks++;
 }
 stops++;
 Drivers.__releaseJunction(blocker);
 let claimed=false;
 for(let i=0;i<150;i++){
  scene.g.vt+=.05;Drivers.update(.05,scene);
  if(q.e===approach&&Drivers.__junctionHeld(q,fork.b))claimed=true;
  if(q.e===next)break;
 }
 assert(claimed&&q.e===next,kind+' did not leave the fork');
 Drivers.__releaseJunction(q);Drivers.fleet.length=0;Drivers.__indexVehicles();
}
// Calendar seed 1 at 245.5s. A van and hatch want the same exit.
// The westbound driver must wait off the turn until it can reserve it.
for(const order of [true,false]){
 const van=car(t1,'van',east,[exit],east.len-.45,.485654);
 const hatch=car(t2,'hatch',prev,[approach,fork,exit],prev.len-.48,.587651);
 Drivers.fleet.push(...(order?[van,hatch]:[hatch,van]));Drivers.__indexVehicles();
 let first=null,both=false;
 for(let i=0;i<160;i++){
  scene.g.vt+=.05;Drivers.update(.05,scene);
  if(Drivers.__junctionHeld(van,fork.b))first||=van;
  if(Drivers.__junctionHeld(hatch,fork.b)){first||=hatch;both=true;}
  assert(!van.retiring&&!hatch.retiring);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(van.kind,Drivers.place(van),hatch.kind,Drivers.place(hatch),.015),'contact on step '+i);
  if(van.e===exit&&hatch.e===exit)break;
 }
 assert(first===van&&both&&van.e===exit&&hatch.e===exit,'turn failed to drain');
 releases++;
 Drivers.__releaseJunction(van);Drivers.__releaseJunction(hatch);
 Drivers.fleet.length=0;Drivers.__indexVehicles();
}
assert.equal(stops,10);
assert.equal(checks,50250);
assert.equal(releases,2);
console.log('Gurko and Shishman queues passed',{checks,stops,releases});
`)(require('node:assert/strict'))
