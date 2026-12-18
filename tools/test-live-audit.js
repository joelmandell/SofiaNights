'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {audit}=require('./audit-live-transit');
const live=vm.runInNewContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\n;SofiaLive',{WorldScale:{toMetres:n=>n*25}});
const loop={pts:[[10,10],[14,10],[14,14],[10,14],[10,10]],cum:[0,4,8,12,16],len:16};
live.routePaths=()=>[loop];
function frame(s,t,extra={}){
  const time=100000+t*10000;
  const row={...live.point(loop,s,1),id:'private-vehicle',num:'1',kind:'tram',routeId:'TM1',tripId:'private-trip',
    directionId:0,startDate:'20261218',startTime:'04:30:00',observedAt:time,speed:0,bearing:null,...extra};
  return {time,frame:{rows:[row],feedAt:time}};
}
const run=(...frames)=>audit(live,96,25,frames);
for(const dir of [-1,1]){
  const a=frame(-dir,0),b=frame(dir,1),c=frame(3*dir,2);
  const r=run(a,b,b,c);
  assert.equal(r.repeated,1);
  assert.equal(r.pairs,2);
  assert.equal(r.continuous,1);
  assert.equal(r.meanAbsoluteInterpolationResidualMetres,0);
  assert.equal(r.byMode.tram.withSpeed,4);
  assert.equal(r.byMode.tram.withDirection,4);
  assert.equal(r.byMode.tram.withBearing,0);
  assert(!JSON.stringify(r).includes('private-'));
  assert.equal(run(a,b,frame(2*dir,2)).meanAbsoluteInterpolationResidualMetres,12.5);
}
for(const change of [{directionId:1},{startDate:'20261219'},{startTime:'05:30:00'}]){
  const r=run(frame(1,0),frame(2,1,change));
  assert.equal(r.incompatible,1);
  assert.equal(r.pairs,0);
}
assert.equal(run(frame(1,0),frame(2,10)).pairs,0);
console.log('Live audit journey, loop, repeat and privacy checks passed');
const replay=vm.runInNewContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\n;SofiaLive',
 {WorldScale:{toMetres:n=>25*n},GRID:96});
replay.routePaths=()=>[loop];
const moving=[1,2,3].map((s,i)=>{
 const f=frame(s,i,{speed:9,bearing:90,source:'live'});
 f.frame.coverage=new Set(['tram']);
 return f;
});
const progress=audit(replay,96,25,moving,true).progress;
assert.deepEqual(progress,{changed:1,previousOver:1,boundedOver:0,previousAbsoluteMetres:35,boundedAbsoluteMetres:0});
console.log('Held-out distance forecast audit passed');
