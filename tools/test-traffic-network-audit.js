'use strict';
const assert=require('node:assert/strict');
const {graph,repeatableIds,stopCoverage,directedAccess,busRoutes,paintedAccess,networkSources}=require('./audit-traffic-network');

// The two service ways share an OSM vertex. Their pavement must join
// without admitting either way into the motor traffic graph.
const service=graph.reviewedEndpoints.find(row=>row.nodeId===11366269640);
assert.deepEqual(service.projectedEnd,service.projectedStart);
assert.equal(service.gapTiles,0);
assert.equal(service.sameGraphNode,null);
for(const nodeId of [125290062,11453825143,11512178739]){
  const join=graph.reviewedEndpoints.find(row=>row.nodeId===nodeId);
  assert.deepEqual(join.projectedEnd,join.projectedStart);
  assert.equal(join.gapTiles,0);
  assert.equal(join.sameGraphNode,true,'disconnected OSM node '+nodeId);
}
assert.equal(repeatableIds.nodes,graph.nodes);
assert.equal(repeatableIds.edges,graph.directedEdges);
assert.equal(repeatableIds.buses,busRoutes.runs);
assert.equal(repeatableIds.buses,stopCoverage.road.runs);
assert.ok(repeatableIds.rail>0&&repeatableIds.rail<=stopCoverage.rail.runs);
for(const kind of ['bus','trolleybus']){
  const access=directedAccess.find(a=>a.kind===kind);
  assert.ok(access.throughEdges>0&&access.throughEdges<=access.edges,kind);
  assert.ok(access.entries>access.entriesWithoutExit.length,kind);
}
console.log('Repeatable graph and transit IDs, directed access checked',repeatableIds);

// Guard the reviewed discontinuities by run and directed segment. A
// repaired connection may disappear without permitting a gap elsewhere.
const reviewed=new Set();
function record(runs,from,to,dir='forward'){
  for(const run of runs.split(' '))reviewed.add([run,'osm:'+from+':segment:0:'+dir,'osm:'+to+':segment:0:'+dir].join('/'));
}
record('1:shape:5rnulw 2:shape:1b6pae2 5:shape:1b4r1dw 7:shape:1xxims1 8:shape:u4q8bw 9:shape:e9pyb8',157725694,544840016);
assert.ok(busRoutes.samples>0);
for(const gap of busRoutes.continuity.gaps){
  assert.ok(gap.from.some(a=>gap.to.some(b=>reviewed.delete([gap.run,a,b].join('/')))),
    'New directed route discontinuity '+JSON.stringify(gap));
}
console.log('Outstanding directed route gaps',busRoutes.continuity.gaps.length);
const laneFailures=new Set(busRoutes.continuity.gaps.map(g=>g.run+'/'+g.sample));
for(const gap of busRoutes.relationContinuity.gaps){
  assert.ok(laneFailures.has(gap.run+'/'+gap.sample),'unexplained source gap '+gap.run);
  assert(!gap.from.some(id=>id.startsWith('osm:157725694:')),'lost Skobelev tunnel relation');
}
console.log('Outstanding unshifted relation-to-graph gaps',busRoutes.relationContinuity.gaps.length);
assert.deepEqual(busRoutes.relationContinuity.gaps,[]);
// Source evidence must remain independent of admission to the car graph.
// The reverse line 9 sample spans a short intermediate member on Rakovski.
const review=busRoutes.sourceReview;
assert.equal(review.timestamp,'2026-12-09T21:20:55Z');
assert.deepEqual(review.unresolved,[]);
assert.equal(review.verified.length,busRoutes.relationContinuity.gaps.length);
assert.equal(review.gradeMismatches.length+review.verified.length,busRoutes.continuity.gaps.length);
for(const row of review.verified){
  const expected=row.relation===20733709?[1119346534,11453825143]:
    row.relation===16364046?[11453825143,1119346534]:
    row.relation===16868617?[11512178739]:[125290062];
  assert.deepEqual(row.sharedNodes,expected,row.run+' OSM chain');
  if(row.relation===20733709)assert.deepEqual(row.ways,[-670304475,-22893221,-1234144805]);
}
for(const row of review.gradeMismatches){
  assert.deepEqual(row.ways,[544840020,544840019,544840016,946378367]);
  assert.equal(row.portalNode,5266329262);
}
console.log('Ordered OSM fragments verified',review.verified.length,'surface/tunnel mismatches',review.gradeMismatches.length);
// The directed graph walk must also admit every simulated through pose
// at the correct level, including the lateral shift beside the tram.
const grade=busRoutes.gradeContinuity;
assert.equal(grade.runs,busRoutes.runs);
assert.equal(grade.samples,busRoutes.samples);
assert.deepEqual(grade.gaps,[]);
assert.deepEqual(grade.shiftedRuns.map(q=>q.relation).sort(),
  [13973778,13974505,14156822,14597380,15066858,16364046]);
for(const {run,spans,samples} of grade.shiftedRuns){
  let next=0;
  for(const span of spans){
    assert.equal(span.first,next,run+' missing sample');
    assert(span.last>=span.first&&span.maxRelationOffsetTiles<.22);
    next=span.last+1;
  }
  assert.equal(next,samples);
  const approach=spans.findIndex(s=>s.edge==='osm:544840020:segment:0:forward');
  assert(approach>=0);
  const portal=spans.slice(approach,approach+6);
  assert.deepEqual(portal.map(q=>q.edge),[
    'osm:544840020:segment:0:forward','osm:544840019:segment:0:forward',
    'osm:544840016:segment:0:forward','osm:946378367:segment:0:forward',
    'osm:946378367:segment:1:forward','osm:946378367:segment:2:forward'
  ],run);
  assert.deepEqual(portal.map(q=>q.underground),[false,false,true,true,true,true]);
  assert(portal.every(q=>q.maxCentreOffsetTiles<.47));
  for(const gap of busRoutes.continuity.gaps.filter(q=>q.run===run)){
    const tunnel=portal[2];
    assert(gap.sample>=tunnel.first&&gap.sample<=tunnel.last,run+' unexplained planar gap');
  }
}
console.log('Directed walks with matching bus centre, heading and level',grade.runs,grade.samples);
assert.equal(repeatableIds.controllers,networkSources.controllers.length);
assert(paintedAccess.paintedSources.length>0);
for(const r of paintedAccess.paintedSources){
  assert.equal(r.laneSource,'game');
  assert.equal(r.totalSource,'game');
  assert(paintedAccess.added.includes(r.id));
}
