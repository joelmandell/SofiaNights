'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
for(const mapped of [true,false]){
  const source=mapped?code:code.replace('const SOFIA_SIGNAL_SNAPSHOT =','const SOFIA_SIGNAL_SNAPSHOT=null;const unusedSnapshot=');
  new Function('assert','mapped',prefix+source+`
const report=Drivers.networkSources(),snap=report.signalSnapshot;
assert.equal(report.turnRules,'simulated');
assert.equal(report.restrictionRelations,false);
const edges=Drivers.__roundTest().edges;
const roads=new Map(report.roads.map(r=>[r.id,r]));
assert.equal(roads.size,edges.length);
for(const e of edges){
  const r=roads.get(e.id);
  assert.equal(r.way,String(e.road.i));
  assert.equal(r.totalLanes,e.road.l);
  assert.equal(r.totalSource,e.road.laneSource);
  assert.equal(r.lanes,e.lanes);
  if(r.laneSource==='tag'){
    assert(e.one||e.round);
    assert.equal(r.totalSource,'tag');
    assert.equal(r.totalLanes,e.lanes);
  }
}
assert(report.roads.some(r=>r.laneSource==='clearance'&&r.lanes<r.totalLanes));
assert(report.roads.some(r=>r.totalSource==='tag'&&r.laneSource==='inferred-split'));
const ids=new Set(report.controllers.map(s=>s.id));
assert(ids.size>0&&ids.size===Drivers.signals.length);
for(const s of report.controllers){
  assert.equal(s.source,mapped?'osm':'inferred');
  assert.equal(s.timing,'simulated');
  assert.equal(s.headPlacement,'inferred');
  assert(s.approaches.length&&s.approaches.every(id=>roads.has(id)));
  assert.equal(s.observations.length>0,mapped);
  for(const p of s.observations)assert.equal(p.distanceTiles,Math.hypot(s.x-p.x,s.y-p.y));
}
const retained=report.controllers.flatMap(s=>s.observations);
assert.equal(retained.length+snap.suppressed.length,snap.matched);
assert(snap.suppressed.every(p=>ids.has(p.nearby)));
const points=[...retained,...snap.suppressed,...snap.unmatched];
const original=SOFIA_SIGNAL_SNAPSHOT?.nodes||[];
assert.equal(points.length,original.length);
const byId=new Map(points.map(p=>[p.id,p]));
assert.equal(byId.size,points.length);
for(const p of original){
  const q=byId.get(p.id);
  assert.deepEqual([q.x,q.y,q.direction??null],[p.x,p.y,p.direction??null]);
}
const first=report.controllers[0];
first.approaches.length=0;
if(mapped)first.observations[0].x=-1;
const again=Drivers.networkSources().controllers[0];
assert(again.approaches.length>0&&(!mapped||again.observations[0].x!==-1));
`)(assert,mapped);
}
