'use strict';
const assert=require('node:assert/strict');
const {graph,repeatableIds,stopCoverage,directedAccess,busRoutes,paintedAccess,networkSources}=require('./audit-traffic-network');

// The two service ways share an OSM vertex. Their pavement must join
// without admitting either way into the motor traffic graph.
const service=graph.reviewedEndpoints.find(row=>row.nodeId===11366269640);
assert.deepEqual(service.projectedEnd,service.projectedStart);
assert.equal(service.gapTiles,0);
assert.equal(service.sameGraphNode,null);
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
record('72:shape:10mx8qj 76:shape:g3iy6e 204:shape:g3iy6e 304:shape:g3iy6e 604:shape:g3iy6e',276767618,673724111);
record('9:shape:e9pyb8',1234144805,22893221);
record('9:shape:1ar9uic',670304475,1234144805,'reverse');
record('N3:shape:1lj7qm',1248250644,1239220395);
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
console.log('Outstanding source gaps',busRoutes.relationContinuity.gaps.length);
assert.equal(repeatableIds.controllers,networkSources.controllers.length);
assert(paintedAccess.paintedSources.length>0);
for(const r of paintedAccess.paintedSources){
  assert.equal(r.laneSource,'game');
  assert.equal(r.totalSource,'game');
  assert(paintedAccess.added.includes(r.id));
}
