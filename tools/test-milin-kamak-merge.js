#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const g=new Game(),R={g,networkTrams:[],peds:[],nearPeds:()=>[]};
Drivers.update(.001,R);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest(),find=(id,d='forward')=>graph.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const arm=find(157691307),exit=find(280990335),node=arm.b;
const bus=Drivers.buses.find(b=>b.r.id==='204:shape:g3iy6e');
const event=Drivers.__busJunctionEvents(bus.r).find(q=>q.node.x===node.x&&q.node.y===node.y);
const p=(b,s)=>Drivers.placeBus({...b,s,bay:0});
const poses=[];
// The diagonal boulevard sweeps the mouth of Milin Kamak and the
// side-street turn passes close to a second coach stopped on red.
const lines=new Set(),waiting=[],sweeps=[];
for(const r of Drivers.__busRoutes()){
  const ev=Drivers.__busJunctionEvents(r).find(q=>q.node.x===node.x&&q.node.y===node.y&&q.dx>.9);
  if(!ev)continue;
  const coach={kind:r.kind,r,dir:1};
  const line=ev.s-VehicleGeometry.size(r.kind).l-ev.setback;
  const q=p(coach,line);
  assert(Drivers.__roadClear(r.kind,q.x,q.y,q.ang));
  lines.add(String(r.num));waiting.push({kind:r.kind,p:q});
  for(let i=-200;i<=200;i++)sweeps.push({kind:r.kind,p:p(coach,ev.s+i*.005)});
}
for(const id of ['72','76','204','304','604'])assert(lines.has(id),'missing route '+id);
for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let lane=0;lane<arm.lanes;lane++){
  if(!graph.legalTurn(arm,exit,kind))continue;
  const l=graph.laneOffset(arm,lane,kind),n=graph.laneOffset(exit,lane,kind);
  const line=arm.len-graph.entryStopLine(arm,exit,VehicleGeometry.size(kind).l);
  const stopped=Drivers.place({kind,e:arm,next:exit,s:line,lane:l.idx,off:l.off});
  assert(Drivers.__roadClear(kind,stopped.x,stopped.y,stopped.ang));
  for(const q of sweeps)assert(!Drivers.__vehicleFootprintsOverlap(kind,stopped,q.kind,q.p,.025),'coach struck waiting '+kind);
  for(let i=-225;i<=250;i++){
    const d=i*.004;
    const c=d<0?{kind,e:arm,next:exit,s:arm.len+d,lane:l.idx,off:l.off}:
      {kind,e:exit,s:d,prev:arm,prevOff:l.off,off:n.off,lane:n.idx,next:null};
    const pose=Drivers.place(c);poses.push(pose);
    for(const q of waiting)assert(!Drivers.__vehicleFootprintsOverlap(kind,pose,q.kind,q.p,.025),'turning '+kind+' hit the coach queue');
  }
}

// Seed 42 recorded a van stalled beside 204 and its follower 604.
// Simulate both phases, ensuring all three leave without a recovery.
const kind='van',body=VehicleGeometry.size(kind).l,lane=graph.laneOffset(arm,0,kind),line=arm.len-graph.entryStopLine(arm,exit,body);
const car={id:'car:106',kind,e:arm,next:exit,s:line-.23,off:lane.off,lane:lane.idx,v:.64,speed:.58,seed:4,distance:0,stuck:0,junctions:new Set(),routeEdges:[exit],chosen:true,goal:null};
const tail=Drivers.buses.find(b=>b.r.id==='604:shape:g3iy6e');
for(const [coach,d] of [[bus,.86],[tail,1.66]])Object.assign(coach,{s:event.s-d,bay:0,dir:1,wait:0,layover:0,retired:false,stop:-1});
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.splice(0,Drivers.buses.length,bus,tail);Drivers.__indexVehicles();

let passed=false,held=false,followerWait=false,frames=0;
for(;frames<320;frames++){
  g.vt=24+.05*frames;Drivers.update(.05,R);
  for(const q of [bus,tail]){
    assert(!q.retired&&Drivers.buses.includes(q));
    assert(!Drivers.__vehicleFootprintsOverlap(kind,Drivers.place(car),q.kind,Drivers.placeBus(q),.025));
  }
  assert(!car.retiring&&Drivers.fleet.includes(car));
  assert(!Drivers.__vehicleFootprintsOverlap(bus.kind,Drivers.placeBus(bus),tail.kind,Drivers.placeBus(tail),0));
  held||=car.waitReason==='signal'&&Math.abs(line-car.s)<1e-6&&bus.s>event.s-.36;
  followerWait||=tail.waitReason==='signal'&&car.e===exit;
  if(car.e===exit&&car.distance>1.3&&tail.s>event.s+1&&bus.s>event.s+1){passed=true;break;}
}
assert(passed&&held&&followerWait,JSON.stringify({passed,held,followerWait}));
return {lines:[...lines],carPoses:poses.length,coachPoses:sweeps.length,frames,held,followerWait};
`;
console.log('Milin Kamak and Evlogi merge passed:',new Function('assert',prefix+code+'\n'+test)(require('node:assert/strict')));
