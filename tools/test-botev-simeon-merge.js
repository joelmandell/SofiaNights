#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const arm=find(672924367),entry=find(267650891),node=arm.b;
const driver=(id,e,next,kind,s,lane=0)=>({id,kind,e,next,s,off:graph.laneOffset(e,lane,kind).off,lane,
 v:.6,speed:.6,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],chosen:true,goal:null});
const before=find(672924370),exit=find(20277457),poses=[];
for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<before.lanes;lane++){
 if(!graph.legalTurn(before,entry,kind)||!graph.legalTurn(entry,exit,kind))continue;
 const l=graph.laneOffset(before,lane,kind),n=graph.laneOffset(entry,lane,kind),m=graph.laneOffset(exit,n.idx,kind);
 for(let d=-.7;d<1.6;d+=.004){
 const p=Drivers.place(d<0?{kind,e:before,next:entry,s:before.len+d,lane:l.idx,off:l.off}:d<entry.len?
 {kind,e:entry,s:d,prev:before,prevOff:l.off,off:n.off,lane:n.idx,next:exit}:
 {kind,e:exit,s:d-entry.len,prev:entry,prevOff:n.off,off:m.off,lane:m.idx,next:null});
 poses.push({kind,p,d});
 }
}

assert.equal(arm.b,entry.b);
assert.equal(before.b,entry.a);
assert(poses.length>=5000);
let checked=0;
for(const next of node.out)for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<arm.lanes;lane++){
  if(!graph.legalTurn(arm,next,kind))continue;
  const body=VehicleGeometry.size(kind).l,line=arm.len-graph.entryStopLine(arm,next,body);
  const c=driver('waiting',arm,next,kind,line,lane),pose=Drivers.place(c);
  assert(line>0&&Drivers.__roadClear(kind,pose.x,pose.y,pose.ang));
  for(const q of poses){
    assert(!Drivers.__vehicleFootprintsOverlap(kind,pose,q.kind,q.p,.025),'northbound queue obstructs eastbound turn');
    checked++;
  }
}

// Seed 42 during the morning rush. Start upstream of the first stop
// line so the simulation, not the fixture, acquires the first claim.
const a=driver('car:81',arm,exit,'sedan',.50),b=driver('car:123',before,entry,'sedan',before.len-.43);
a.v=a.speed=.7174135793466121;b.v=.68;b.speed=.09;b.routeEdges=[entry,exit];
Drivers.fleet.splice(0,Drivers.fleet.length,a,b);Drivers.buses.splice(0);Drivers.__indexVehicles();

let passed=false,held=false,frames=0;
for(;frames<320;frames++){
  g.vt=30.4+.05*frames;Drivers.update(.05,R);
  assert(!Drivers.__vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b),.025));
  assert(!a.retiring&&!b.retiring&&Drivers.fleet.includes(a)&&Drivers.fleet.includes(b));
  held||=a.waitReason==='junction'&&b.e===entry;
  if(a.e===exit&&b.e===exit&&a.distance>1.5&&b.distance>1.7){passed=true;break;}
}
assert(passed&&held,'northbound traffic failed to yield and clear the median');
return {checked,frames,passed,held};
`;
console.log('Tsar Simeon turn from Botev passed:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
