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

// Timetable counts refer to the in-game service clock. The count cannot
// convert a stopped or unavailable estimate into a scheduled arrival.
const timetable=['transit-calendar-data','transit-calendar','live']
 .map(n=>fs.readFileSync(require.resolve('../game/js/'+n+'.js'),'utf8')).join('\n');
const {L,C}=vm.runInNewContext(timetable+'\n;({L:SofiaLive,C:TransitCalendar})',
 {WorldScale:{toMetres:n=>n*25},GRID:96});
L.routePaths=()=>[path];
L.HANDOFF_MS=0;
const t0=2e12;
for(const kind of ['bus','trolleybus','tram']){
 const id=kind+':no-progress';
 const update=(s,x,speed)=>{
   const observedAt=t0+s*1000;
   const row={id,kind,routeId:kind+'1',num:'1',tripId:'run',x,y:10,bearing:90,observedAt,speed,stopped:false,source:'live'};
   L.apply({rows:[row],coverage:new Set([kind]),feedAt:observedAt},observedAt);
   return L.list(kind,observedAt)[0];
 };
 update(0,3,4);
 const still=update(20,3.01,30);
 assert(still.noProgress&&!still.stopped);
 const seconds=L.conservativeEta(4,still,0,t0+20000);
 assert.equal(seconds,null);
 const e=L.arrivalDetails(kind,{num:'1',seconds,noProgress:true,live:true,observedAt:t0+20000},t0+33000);
 assert.equal(e.status,'no-progress');
 assert.equal(e.ageSeconds,13);
 const departed=update(40,5,4);
 assert(L.conservativeEta(4,departed,0,t0+40000)>0);
 for(const change of [{matchUncertainty:.9},{validUntil:t0+39000},{routeRevision:-1}])
   assert.equal(L.conservativeEta(4,{...departed,...change},0,t0+40000),null);
}
const forecast=()=>L.arrivalDetails('bus',{num:'N1',seconds:null,stale:true,observedAt:t0},t0+92000);
C.sync({t:(1+2/24-.665)*420});
assert.equal(forecast().scheduledVehicles,2);
C.sync({t:(1+12/24-.665)*420});
assert.equal(forecast().scheduledVehicles,0);
assert.equal(forecast().seconds,null);
assert.equal(forecast().status,'stale');
assert.equal(L.arrivalDetails('bus',{num:'unknown'}).scheduledVehicles,null);
console.log('No-progress, confidence and separate in-game service counts passed');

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
