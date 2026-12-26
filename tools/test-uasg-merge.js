#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const side=find(661793085),arm=find(676835085,'reverse'),node=arm.b;
const bend=find(908498529,'reverse'),exit=find(673693843,'reverse'),signal=arm.a,blvd=find(280990333);
assert(side.b===node&&node===bend.a&&signal===blvd.b);
const kinds=['semi','van','sedan','police','hatch','taxi'];
const movers=[],waiting=[],services=[];
let pairs=0;
function sample(e,next,turn){
  for(const kind of kinds)for(let lane=0;lane<e.lanes;lane++){
    if(!graph.legalTurn(e,next,kind))continue;
    const a=graph.laneOffset(e,lane,kind),b=graph.laneOffset(next,a.idx,kind);
    const actor={kind,e,next,lane:a.idx,off:a.off};
    const line=graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
    if(e===side||e===arm){
      const p=Drivers.place({...actor,s:e.len-line});
      assert(e.len>line&&Drivers.__roadClear(kind,p.x,p.y,p.ang),'unsafe queue on '+e.id);
      waiting.push({e,kind,p});
    }
    for(let d=turn?-line:-Math.min(1.7,e.len);d<Math.min(1.7,next.len);d+=.004){
      const p=Drivers.place(d<0?{...actor,s:e.len+d}:
        {kind,e:next,s:d,prev:e,prevOff:a.off,lane:b.idx,off:b.off});
      movers.push({kind,p,e});
    }
  }
}
function check(){
  assert(movers.length&&waiting.length);
  for(const stopped of waiting)for(const moving of movers){
    if(stopped.e===moving.e)continue;
    assert(!Drivers.__vehicleFootprintsOverlap(moving.kind,moving.p,stopped.kind,stopped.p,.025),
      moving.kind+' on '+moving.e.id+' conflicts with '+stopped.kind+' on '+stopped.e.id);
    pairs++;
  }
}

// The uncontrolled southern fork converges on a short taper beside the
// turnback. Sweep both through movements and both Krum Popov exits.
for(const e of node.incoming)for(const next of node.out)if(e.twin!==next)sample(e,next,false);
check();
movers.length=waiting.length=0;

// At the northern light the coach travels on while the car turns right.
// Check the whole turn from its own stop line, on every lane.
sample(blvd,arm,true);
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===signal.x&&q.node.y===signal.y&&q.dx>.9);
  if(!event)continue;
  const s=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
  const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
  assert(Drivers.__roadClear(r.kind,p.x,p.y,p.ang),'unsafe coach queue on '+r.id);
  services.push(r.num);
  waiting.push({e:r,kind:r.kind,p,s});
}
assert.deepEqual(services.sort(),['204','304','604','72','76']);
check();

// Recreate both seed 1 dense rush-hour freezes, starting upstream.
const driver=(id,e,next,kind,s,v,speed=v)=>({id,kind,e,next,s,off:graph.laneOffset(e,0,kind).off,lane:0,
  v,speed,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const sedan=driver('car:24',arm,bend,'sedan',.74106816111-.68992321946*.6875,.68992321946);
const sideCar=driver('car:106',side,bend,'sedan',3.64063430595-.65582928371*.7,.65582928371);
for(const c of [sedan,sideCar])c.routeEdges=[bend,exit];
const hatch=driver('car:97',blvd,arm,'hatch',blvd.len-.2,.52655393247,0);
hatch.routeEdges=[arm,bend,exit];
const bus=Drivers.buses.find(b=>b.r.id==='72:shape:10mx8qj');
const queue=waiting.find(w=>w.e===bus.r);
const frames=[];
for(const north of [false,true]){
  const cars=north?[hatch]:[sedan,sideCar];
  if(north)Object.assign(bus,{s:38.780,bay:0,wait:0,stopProfileSpeed:bus.v});
  Drivers.fleet.splice(0,Drivers.fleet.length,...cars);
  Drivers.buses.splice(0,Drivers.buses.length,...(north?[bus]:[]));
  Drivers.__indexVehicles();
  let passed=false,held=false,i=0;
  for(;i<220;i++){
    g.vt=(north?94.05:33.55)+.05*i;
    Drivers.update(.05,R);
    for(const c of cars)assert(Drivers.fleet.includes(c)&&!c.retiring);
    if(north){
      assert(Drivers.buses.includes(bus));
      assert(!Drivers.__vehicleFootprintsOverlap(hatch.kind,Drivers.place(hatch),bus.kind,Drivers.placeBus(bus),.025));
      held||=Drivers.__junctionHeld(hatch,signal)&&bus.waitReason==='junction'&&Math.abs(bus.s-queue.s)<1e-6;
      passed=hatch.distance>1.8&&bus.s>41;
    }else{
      assert(!Drivers.__vehicleFootprintsOverlap(sedan.kind,Drivers.place(sedan),sideCar.kind,Drivers.place(sideCar),.025));
      held||=Drivers.__junctionHeld(sideCar,node)&&sedan.waitReason==='junction';
      passed=cars.every(c=>c.distance>1.8&&c.e===exit);
    }
    if(passed)break;
  }
  assert(held&&passed,'failed to yield or clear at UASG, northern signal = '+north);
  frames.push(i+1);
}
return {pairs,services,frames};
`;
console.log('UASG merge clearance',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
