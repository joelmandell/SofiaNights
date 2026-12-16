'use strict';
const assert=require('node:assert/strict');
const {graph,repeatableIds,stopCoverage,directedAccess,busRoutes}=require('./audit-traffic-network');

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
