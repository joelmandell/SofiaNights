'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const live=vm.runInNewContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\n;SofiaLive',
 {WorldScale:{toMetres:n=>n*25},GRID:96});
const path={pts:[[1,10],[40,10]],cum:[0,39],len:39};
live.routePaths=()=>[path];
live.HANDOFF_MS=0;
for(const kind of ['bus','trolleybus','tram']){
 const id=kind+':speed',start=2e12;
 function update(x,seconds,receive=seconds){
  const at=start+seconds*1000;
  const row={kind,id,num:'1',routeId:kind+'1',tripId:'trip',x,y:10,bearing:90,observedAt:at,speed:5,stopped:false,source:'live'};
  live.apply({rows:[row],coverage:new Set([kind]),feedAt:at},start+receive*1000);
  return live.tracks.get(id);
 }
 update(2,0);
 // A late packet is not evidence that the vehicle had 20 seconds to travel.
 const jump=update(12,1,20);
 assert(jump.hold&&!jump.motion,'250 metres in one second was accepted on a straight route');
 const held=live.sample(jump,jump.start+jump.duration);
 assert.equal(held.x,2);
 assert.equal(held.reportedX,12);
 assert.equal(held.wheelDistance,0);
 assert.equal(live.conservativeEta(1,held,0,jump.start),null);
 assert(update(12.1,2,21).hold,'a second bad fix renewed the anchor');
 const recovery=update(2.4,3,22);
 assert(recovery.motion&&!recovery.hold);
 assert.equal(live.sample(recovery,recovery.start+recovery.duration).x,2.4);
 // The feed may arrive faster than presentation can catch up. Measure
 // speed between observations, not from the deliberately lagging pose.
 for(let i=4;i<15;i++){
  const q=update(2.4+.6*(i-3),i,i+19);
  assert(q.motion&&!q.hold,'normal progress rejected during playback lag');
 }
}
console.log('Live speed, delayed packets, trusted recovery and playback lag passed');
// A U bend has a short chord but an impossible one-second travel time.
const bend={pts:[[1,1],[1.75,1],[1.75,2],[1,2]],cum:[0,.75,1.75,2.5],len:2.5};
live.routePaths=()=>[bend];
const a={kind:'bus',x:1,y:1,bearing:90,observedAt:1000};
const b={...a,y:2,bearing:270,observedAt:2000};
const diag={};
assert.equal(live.match(a,b,diag),null);
assert(diag.speed);
assert.equal(live.match(a,{...b,observedAt:11000}).distance,2.5);
console.log('Live speed follows route distance on a bend');

// A stable but inflated speed field must not override slower route progress.
live.routePaths=()=>[path];
for(const kind of ['bus','tram','trolleybus']){
 const t=2e12+1000000,id=kind+':progress';
 const update=(s,x,speed=9,tripId='run')=>{
  const observedAt=t+1000*s;
  const row={id,kind,routeId:kind+'1',num:'1',tripId,x,y:10,bearing:90,observedAt,speed,stopped:!speed,source:'live'};
  live.apply({rows:[row],coverage:new Set([kind]),feedAt:observedAt},observedAt);
  return live.sample(live.tracks.get(id),observedAt);
 };
 update(0,2);
 const slow=update(20,4);
 assert.equal(slow.speed,9);
 assert.equal(live.conservativeEta(4,slow,0,t+20000),60,'reported speed overrode 50 m in 20 s');
 const fast=update(40,8);
 assert.equal(live.conservativeEta(4,fast,0,t+40000),40,'sustained movement did not update estimate');
 const stop=update(60,9,0);
 assert.equal(live.conservativeEta(4,stop,0,t+60000),null);
 const departure=update(80,10);
 assert.equal(live.conservativeEta(4,departure,0,t+80000),null);
}
