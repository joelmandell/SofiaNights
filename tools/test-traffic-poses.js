#!/usr/bin/env node
'use strict';
// Exercise the simulation owners together. Advance only wall time between
// reads so any camera sampling live playback independently is detectable.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const setup=prefix.replace('let SofiaLive={covered:()=>false,list:()=>[]};','');
const scripts=['live','ride','vehicleassets','occupancy'].map(name=>
  fs.readFileSync(require.resolve('../game/js/'+name+'.js'),'utf8')).join('\n');
const run=`
const g=new Game(),r=Object.create(Renderer.prototype);
g.nightFactor=()=>0;g.weather='clear';
Object.assign(r,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,pitch:1,pitchT:1,
  _ft:0,_fn:0,flashes:[],floats:[],birds:[],weatherParts:[],quality:1});
Trams.fit(0,GRID);Drivers.build();Drivers.seed(12);
const tick=()=>{Trams.update(.05);r.update(.05);};
tick();
const L=SofiaLive;
L.HANDOFF_MS=0;
const clear=SofiaLiveOccupancy.create({SofiaLive:L,Drivers,Renderer:r,Trams,VehicleGeometry});
let checks=0;
L.setClearance(p=>{checks++;return clear(p);});
const t=Date.now();
const rows=['bus','trolleybus','tram'].map((kind,i)=>({
  kind,id:kind+':frame-test',num:'test',routeId:'test'+i,lineKnown:true,bearing:90,
  speed:5,x:1,y:2+3*i,stopped:false
}));
L.routePaths=v=>[{pts:[[1,v.y],[3,v.y]],cum:[0,2],len:2}];
for(const ms of [0,10000]){
  Date.at=t+ms;
  const fixes=rows.map(v=>({...v,x:v.x+ms/5000,observedAt:t+ms}));
  const feed={rows:fixes,coverage:new Set(rows.map(v=>v.kind)),feedAt:t+ms};
  assert(L.stage(feed,t+ms));tick();
}
Date.at=t+12000;tick();
const posed=L.simulationRows;
assert.equal(posed.length,3);
assert(Object.isFrozen(posed)&&posed.every(Object.isFrozen));
assert(posed.every(a=>a.x>1&&a.x<3),'must exercise moving observations');
const checkRoad=(actor,pose)=>{
  assert(Object.isFrozen(pose));
  const q=Drivers.nearbyVehicles(pose.x,pose.y,0,!!pose.underground).find(v=>v.actor===actor);
  assert(q,'missing indexed vehicle '+actor.id);
  assert.equal(q.p,pose,'collision and paint diverged for '+actor.id);
  if(!pose.underground)assert(r.vehicleAt(pose.x,pose.y,.01));
};
const state=()=>JSON.stringify([g.turn,g.res,Trams.clock,Trams.fleet,randomSeed,
  Drivers.fleet.map(c=>[c.id,c.s,c.e.id,c.driverProfile,SofiaVehicles.variant(c.kind,c.variant).id]),
  Drivers.visibleBuses.map(b=>[b.id,b.s,b.wait,SofiaVehicles.transitProfile(b.kind,b.id).id]),
  Trams.list().map(a=>[a.id,a.x,a.y,a.dwellRemaining,SofiaVehicles.transitProfile('tram',a.id).id])]);
const before=state(),beforeChecks=checks;
for(const ms of [12001,12135,12410]){
  Date.at=t+ms;
  assert.equal(Trams.publishPoses(),r.networkTrams);
  const rail=Trams.list(),road=Drivers.visibleBuses;
  for(const a of posed){
    assert.equal((a.kind==='tram'?rail:road).find(b=>b.id===a.id),a);
    const ride=SofiaRide.vehicle(a);
    assert.deepEqual([ride.x,ride.y],[a.x,a.y]);
  }
  for(const c of Drivers.fleet)checkRoad(c,Drivers.place(c));
  for(const b of road){
    const pose=Drivers.placeBus(b);checkRoad(b,pose);
    assert.equal(Drivers.passengerPose(b),pose);
  }
  for(const tr of Trams.passengerServices()){
    const snapshot=rail.find(v=>v.id===tr.id);
    assert.equal(snapshot,Drivers.passengerPose(tr));
    assert(Object.isFrozen(snapshot)&&(!snapshot.sweepFrom||Object.isFrozen(snapshot.sweepFrom)));
    assert(r.vehicleAt(snapshot.x,snapshot.y,.01));
    assert.equal(snapshot.ang,Math.atan2(snapshot.dy,snapshot.dx));
  }
  rail.reverse();rail.pop();
  assert(Trams.list().every((a,i)=>a===r.networkTrams[i]));
  L.status();
  assert.equal(before,state(),'view read changed actor state or RNG');
  assert.equal(checks,beforeChecks,'presentation re-entered live clearance');
}
const car=Drivers.fleet[0];
const changing={...car,change:{e:car.e,start:car.s-.4,from:car.off,off:car.off+.1}};
const parked={...car,parking:{bay:{entry:car.s-1,center:car.s,exit:car.s+1,offset:car.off+.1}}};
for(const c of [changing,parked]){
  const pose=Drivers.place(c);
  assert(Object.isFrozen(pose));assert.equal(Drivers.place(c),pose);
  c.s+=.01;assert.notEqual(Drivers.place(c),pose);
}
const oldTrams=r.networkTrams;tick();
assert.notEqual(r.networkTrams,oldTrams);assert(checks>beforeChecks);
for(const a of posed){
  const next=L.simulationRows.find(b=>b.id===a.id);
  assert(next.x>a.x);assert.equal(next.sweepFrom.x,a.x);
}
L.stop();
assert(!Drivers.visibleBuses.some(a=>a.source==='live'));
assert(!Trams.list().some(a=>a.source==='live'));
console.log('Read-only traffic poses passed', {cars:Drivers.fleet.length,road:Drivers.visibleBuses.length,
 trams:Trams.list().length,liveModes:posed.length,reads:3});
`;
class Clock extends Date{static at=2e12;static now(){return this.at;}}
new Function('assert','Date',setup+scripts+'\n'+code+'\n'+run)(assert,Clock);
