#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const side=find(950054987),arm=find(375681829,'reverse'),through=find(442132580,'reverse'),exit=find(375681829);
const node=arm.b,turns=[],waiting=[];
assert.equal(side.b,node);
for(const next of node.out)for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<side.lanes;lane++){
  if(!graph.legalTurn(side,next,kind))continue;
  const from=graph.laneOffset(side,lane,kind),to=graph.laneOffset(next,from.idx,kind);
  const approach={kind,e:side,next,lane:from.idx,off:from.off};
  const line=side.len-graph.entryStopLine(side,next,VehicleGeometry.size(kind).l);
  assert(line>0);
  waiting.push({kind,p:Drivers.place({...approach,s:line})});
  for(let d=-side.len;d<1.6;d+=.004){
    const p=Drivers.place(d<0?{...approach,s:side.len+d}:
      {kind,e:next,s:d,prev:side,prevOff:from.off,lane:to.idx,off:to.off});
    turns.push({kind,p});
  }
}

// Check both orders, including return paths. A side-street vehicle
// holding the box must clear the stopped coaches and vice versa.
let approaches=0,pairs=0;
for(const r of new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean))){
  const event=Drivers.__busJunctionEvents(r).find(q=>q.node===node);
  if(!event)continue;
  approaches++;
  const line=event.s-VehicleGeometry.size(r.kind).l-Math.max(.045,event.setback||0);
  const pose=s=>Drivers.placeBus({r,kind:r.kind,s,bay:0,dir:1});
  const stop=pose(line);
  assert(Drivers.__roadClear(r.kind,stop.x,stop.y,stop.ang));
  for(const turn of turns){
    assert(!Drivers.__vehicleFootprintsOverlap(r.kind,stop,turn.kind,turn.p,.025),r.id+' blocks '+turn.kind+' turn');
    pairs++;
  }
  for(let d=-1.2;d<1.2;d+=.008){
    const p=pose(event.s+d);
    for(const parked of waiting){
      assert(!Drivers.__vehicleFootprintsOverlap(r.kind,p,parked.kind,parked.p,.025),parked.kind+' blocks '+r.id);
      pairs++;
    }
  }
}
assert(approaches>=11&&turns.length>=14000);

// Recreate the queue at Dyakon Ignatiy independently of fleet seeding.
// Both coaches start upstream, before the sedan acquires the junction.
const driver=(id,e,next,kind,s,lane,v,speed=v)=>({id,kind,e,next,s,off:graph.laneOffset(e,lane,kind).off,lane,
  v,speed,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const sedan=driver('sedan',side,exit,'sedan',.13854,1,.5506916250661016);
const hatch=driver('hatch',arm,through,'hatch',2.96,0,.7195646761544049,.48);
sedan.prev=find(1454862749);sedan.prevOff=graph.laneOffset(sedan.prev,1,sedan.kind).off;
const east=Drivers.buses.find(b=>b.r.id==='N2:shape:kspxwl');
const west=Drivers.buses.find(b=>b.r.id==='200:shape:8ehxjl');
Object.assign(east,{s:47.02,bay:0,wait:0,stopProfileSpeed:east.v});
Object.assign(west,{s:38.38,bay:0,wait:0,stopProfileSpeed:west.v});
Drivers.fleet.splice(0,Drivers.fleet.length,sedan,hatch);
Drivers.buses.splice(0,Drivers.buses.length,east,west);Drivers.__indexVehicles();
let passed=false,held=false,frames=0;
for(;frames<320;frames++){
  g.vt=37.25+.05*frames;Drivers.update(.05,R);
  for(const c of [sedan,hatch]){
    assert(Drivers.fleet.includes(c)&&!c.retiring);
    for(const b of [east,west]){
      assert(Drivers.buses.includes(b)&&!b.retired&&!b.recoveryReason);
      assert(!Drivers.__vehicleFootprintsOverlap(c.kind,Drivers.place(c),b.kind,Drivers.placeBus(b),.025));
    }
  }
  assert(!Drivers.__vehicleFootprintsOverlap(sedan.kind,Drivers.place(sedan),hatch.kind,Drivers.place(hatch),.025));
  assert(!Drivers.__vehicleFootprintsOverlap(east.kind,Drivers.placeBus(east),west.kind,Drivers.placeBus(west)));
  held||=Drivers.__junctionHeld(sedan,node)&&east.waitReason==='junction';
  if(sedan.e===exit&&hatch.e===through&&sedan.distance>2&&hatch.distance>2.5&&east.s>49&&west.s>40.7){passed=true;break;}
}
assert(passed&&held,'sedan, N2, 200 or the following hatchback failed to clear');
return {approaches,pairs,frames,passed,held};
`;
console.log('Tsar Osvoboditel and Dyakon Ignatiy passed:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
