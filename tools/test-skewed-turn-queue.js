'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest();
function check(queue,enter,out,leave,forward=false){
 const find=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
 const approach=forward?find(queue):find(queue).twin;
 const turn=find(enter),outgoing=find(out);
 const exit=leave?find(leave):turn.twin;
 assert(turn.b===approach.b&&outgoing.a===turn.b&&exit.a===turn.b);
 const kinds=['hatch','sedan','taxi','police','van','semi'];
 const moving=[];
 for(const kind of kinds)for(let l=0;l<turn.lanes;l++){
  const lane=g.laneOffset(turn,l,kind),after=g.laneOffset(outgoing,lane.idx,kind);
  for(let i=-100;i<=100;i++){
   const c=i<0?{e:turn,next:outgoing,s:turn.len+i/100,...lane,lane:lane.idx}:
    {e:outgoing,prev:turn,prevOff:lane.off,s:i/100,...after,lane:after.idx};
   moving.push({kind,p:Drivers.place({...c,kind})});
  }
 }
 for(const kind of kinds){
  const body=VehicleGeometry.size(kind).l,lane=g.laneOffset(approach,0,kind);
  const hit=line=>{
   const p=Drivers.place({kind,e:approach,next:exit,s:approach.len-line,off:lane.off,lane:0});
   return moving.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p));
  };
  assert(hit(body+.045),'old approach queue must reproduce the turn conflict');
  const line=g.entryStopLine(approach,exit,body);
  assert(line<approach.len&&!hit(line),kind+' obstructs the turning lane');
 }
}
check('258890155','691268843','258890155','258890156');
check('953078700','69975255','1209298975');
check('455401389','936872660','936872662','936872662',true);
check('936872660','455401389','936872662','936872662',true);
console.log('Skewed queues clear all six vehicle classes');
`)(assert);

// At the unsignalled merge use the actual waiting pose. A sedan or
// police car can still cross the queue after its centre changes edges.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(69975255),next=find(953078700),arm=find(346640091);
assert(!e.b.signal&&e.b===arm.b&&next.a===e.b);
const [waiting,car]=Drivers.fleet;
Drivers.fleet.splice(2);
for(const kind of ['semi','van','sedan','police','taxi','hatch']){
 for(const k of ['sedan','police']){
  for(const [c,a,type,s] of [[waiting,e,kind,e.len-VehicleGeometry.size(kind).l-.5],[car,arm,k,arm.len-.32]]){
   Object.assign(c,{kind:type,e:a,next,prev:null,s,lane:0,off:g.laneOffset(a,0,type).off,
    v:.66,speed:.45,chosen:true,routeEdges:[next],goal:next.b,stuck:0,junctions:new Set()});
  }
  Drivers.__indexVehicles();
  assert(Drivers.__claimJunction(car,e.b,.85));
  let held=false;
  for(let i=0;i<200&&waiting.e===e;i++){
   Drivers.update(.05,{g:{vt:425.5+i*.05},nearPeds:()=>[],networkTrams:[]});
   held||=waiting.waitReason==='junction';
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(waiting),k,Drivers.place(car),.005),
    kind+' clipped merging '+k+' at '+i);
  }
  assert(held&&waiting.e===next,kind+' did not wait and resume');
  for(const c of [waiting,car])Drivers.__releaseJunction(c);
 }
}
`)(assert);
