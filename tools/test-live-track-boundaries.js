'use strict';
// Isolated clock, geometry and ownership probes. The full live feed test
// also decodes GTFS-RT and exercises the bundled Sofia line 84 path.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const start=2e12;
const base={kind:'bus',id:'bus:1',num:'1',lineKnown:true,tripId:'run',routeId:'A1',
  x:3,y:10,bearing:90,directionId:0,stopSequence:3,at:'a',source:'live',observedAt:start};
const row=(ms,fields={})=>({...base,observedAt:start+ms,...fields});
const publish=(live,ms,rows,feedMs=ms)=>{
  live.apply({rows,coverage:new Set(rows.map(v=>v.kind)),receivedAt:start+ms,feedAt:start+feedMs},start+ms);
};
function setup(){
  const env={WorldScale:{toMetres:n=>n*25},GRID:96,
    SOFIA_BUS:[{mode:'bus',n:'1',p:[[1,10],[25,10]]}]};
  const live=vm.runInNewContext(source+'\n;SofiaLive',env);
  return {live,env};
}

// Every row in a sliding partial-feed window has its own age. The hard
// cap protects an in-board observation even against newer outside IDs.
for(const flip of [true,false]){
  const {live:L}=setup();
  L.MAX_TRACKS=3;
  const rows=['z','a','b'].map(id=>row(0,{id:'bus:'+id}));
  publish(L,0,flip?rows.reverse():rows);
  publish(L,5000,[row(5000,{id:'bus:outside',x:102}),row(5000,{id:'bus:c'})]);
  assert.deepEqual([...L.tracks.keys()].sort(),['bus:a','bus:b','bus:c']);
  L.beginSimulationFrame(start+L.MAX_AGE+L.HANDOFF_MS+1);
  assert.deepEqual([...L.tracks.keys()],['bus:c']);
  L.beginSimulationFrame(start+5001+L.MAX_AGE+L.HANDOFF_MS);
  assert.equal(L.tracks.size,0);
  assert.equal(L.handoffs.size,0);
}

{
  const {live:L,env}=setup();
  const first=L.routePaths(base,start);
  assert.equal(L.routePaths(base,start+1000),first);
  L.beginSimulationFrame(start+1001+L.ROUTE_TTL);
  assert.equal(L.routeCache.size,0);
  assert.notEqual(L.routePaths(base,start+1001+L.ROUTE_TTL),first);
  L.clearObservations();
  publish(L,0,[base]);
  publish(L,10000,[row(10000,{x:4})]);
  const t=L.tracks.get(base.id),mid=L.sample(t,start+15000);
  assert.equal(mid.x,3.5);
  assert.equal(mid.routeVariant,0);
  assert.equal(mid.routeRevision,L.routeRevision);
  assert.equal(mid.matchUncertainty,0);
  assert.equal(L.sample(t,start+99999).x,4);
  L.beginSimulationFrame(start+15000);L.captureSimulationFrame();
  assert(L.frameCurrent.size);
  env.SOFIA_BUS=[{mode:'bus',n:'1',p:[[1,11],[10,11]]}];
  L.beginSimulationFrame(start+15100);
  assert.equal(L.tracks.size,0);
  assert.equal(L.framePrevious.size,0);
  assert.equal(L.handoffs.size,0);
  assert.equal(L.routeRevision,mid.routeRevision+1);
  const updated=L.routePaths(base);
  assert.equal(updated[0].len,9);
  env.SOFIA_BUS[0].p[1][0]=15;
  env.SOFIA_BUS.revision=1;
  assert.equal(L.routePaths(base)[0].len,14);
}

// A header can be considerably older than the vehicle's sensor sample.
// It must neither gain a new lease from an unrelated partial feed nor
// replay the last stale fix if the app resumes after the whole grace.
for(const partial of [true,false]){
  const {live:L}=setup();
  publish(L,0,[base],-80000);
  if(partial)publish(L,5000,[row(5000,{id:'bus:2',num:'2',routeId:'A2'})]);
  const first=t=>L.list('bus',start+t).find(p=>p.id===base.id);
  assert.equal(first(9000).source,'live');
  assert.equal(first(10001)?.source,partial?undefined:'stale');
  assert(!first(11000));
  assert.equal(L.simOpacity('bus','1',start+11000),1);
}
{
  const {live:L}=setup();
  publish(L,0,[base],-80000);
  assert.equal(L.list('bus',start+11000).length,0);
  publish(L,12000,[row(12000,{x:14})]);
  assert.equal(L.list('bus',start+12000).length,0);
  const p=L.list('bus',start+12000+L.HANDOFF_MS)[0];
  assert.equal(p.x,14);
  assert.equal(p.wheelDistance,0);
  assert.equal(p.sweepFrom,null);
}
{
  const {live:L}=setup();
  publish(L,0,[base]);
  L.beginSimulationFrame(start+3000);L.captureSimulationFrame();
  const t=L.MAX_AGE+1;
  L.beginSimulationFrame(start+t);
  publish(L,t,[row(t,{x:20})]);
  assert.equal(L.list('bus',start+t).length,0,'long displacement skipped serial admission');
  const p=L.list('bus',start+t+L.HANDOFF_MS)[0];
  assert.equal(p.x,20);
  assert.equal(p.sweepFrom,null);
  assert.equal(p.wheelDistance,0);
}

// A noisy report, a new journey and a false stop sequence cannot each
// become the anchor of the following observation.
{
  const {live:L}=setup();
  publish(L,0,[base]);
  publish(L,10000,[row(10000,{stopSequence:null,x:4})]);
  assert.equal(L.tracks.get(base.id).row.stopSequence,null);
  for(const [ms,change] of [[20000,{stopSequence:2}],[30000,{at:'b'}],
      [40000,{routeId:'A2',num:'2'}],[50000,{routeId:'A2',num:'2'}]]){
    publish(L,ms,[row(ms,{...change,x:4.15})]);
    const [p]=L.list('bus',start+ms+1000);
    assert(p.transitionBlocked);
    assert.equal(p.x,4);
    assert.equal(p.num,'1');
    assert.equal(p.matchUncertainty,1);
    assert.equal(L.simOpacity('bus','2',start+ms+1000),1);
    assert.equal(L.simOpacity('bus','1',start+ms+1000),0);
  }
  publish(L,60000,[row(60000,{x:4.6,stopSequence:4,at:'b'})]);
  assert(L.tracks.get(base.id).motion);
}

// A self-crossing near the end of one shape revisits the first point.
// Only the second pass reaches the destination on the legal short arc.
{
  const {live:L,env}=setup();
  env.SOFIA_BUS[0].p=[[3,10],[12,10],[12,4],[3,4],[3,10],[4,10],[4,11]];
  const motion=L.match({...base,bearing:null},row(10000,{x:4,y:11,bearing:180}));
  assert.equal(motion.distance,2);
  assert(motion.a>20);
  assert(motion.uncertainty>0&&motion.uncertainty<1);
  assert.equal(L.match(base,row(10000,{x:4,y:11,bearing:180,directionId:1})),null);
  const before=row(0,{bearing:null});
  const after=row(10000,{x:4,bearing:null});
  env.SOFIA_BUS=[{mode:'bus',n:'1',p:[[3,10],[3.5,9.5],[4,10],[12,10],[12,4],[3,4],[3,10],[3.5,10.5],[4,10]]}];
  const diag={};
  assert.equal(L.match(before,after,diag),null);
  assert(diag.ambiguous);
}
console.log('Live ID retention, route revision, stale headers, serial re-entry, stop order and self-crossings passed');
