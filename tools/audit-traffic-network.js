'use strict';

/* Reproducible Phase 3 audit of the runtime road graph and bundled bus runs.
   This is diagnostic output: it never changes the generated network. */
const { prefix, code } = require('./traffic-fixture-harness');

const audit = new Function(prefix + code + String.raw`
Drivers.update(.001, null);
const graph = Drivers.__roundTest().edges;
const routes = Drivers.__busRoutes();
const parent = new Map();
const nodePositions = new Map();
for (const edge of graph) {
  parent.set(edge.a.id, edge.a.id);
  parent.set(edge.b.id, edge.b.id);
  nodePositions.set(edge.a.id, [edge.a.x, edge.a.y]);
  nodePositions.set(edge.b.id, [edge.b.x, edge.b.y]);
}
function find(id) {
  let root = id;
  while (parent.get(root) !== root) root = parent.get(root);
  while (parent.get(id) !== id) {
    const next = parent.get(id);
    parent.set(id, root);
    id = next;
  }
  return root;
}
for (const edge of graph) {
  const a = find(edge.a.id), b = find(edge.b.id);
  if (a !== b) parent.set(a, b);
}
const componentNodes = new Map();
const componentPositions = new Map();
for (const id of parent.keys()) {
  const root = find(id);
  componentNodes.set(root, (componentNodes.get(root) || 0) + 1);
  const positions = componentPositions.get(root) || [];
  positions.push({ id, x: nodePositions.get(id)[0], y: nodePositions.get(id)[1] });
  componentPositions.set(root, positions);
}
const componentEdges = new Map();
const componentClasses = new Map();
const componentBorderNodes = new Map();
for (const edge of graph) {
  const root = find(edge.a.id);
  componentEdges.set(root, (componentEdges.get(root) || 0) + 1);
  const classes = componentClasses.get(root) || new Set();
  classes.add(edge.road?.c || 'unknown');
  componentClasses.set(root, classes);
  const borderNodes = componentBorderNodes.get(root) || new Set();
  for (const node of [edge.a, edge.b]) if (
    Math.min(node.x, node.y, 96 - node.x, 96 - node.y) < .015
  ) borderNodes.add(node.id);
  componentBorderNodes.set(root, borderNodes);
}
const components = [...componentNodes].map(([id, nodes]) => ({
  id,
  nodes,
  directedEdges: componentEdges.get(id) || 0,
  roadClasses: [...(componentClasses.get(id) || [])].sort(),
  boundaryNodeCount: (componentBorderNodes.get(id) || new Set()).size
})).sort((a, b) => b.nodes - a.nodes || a.id.localeCompare(b.id));

// Tile buckets avoid a fleet-wide line scan for every sample while including
// long graph edges in every grid cell their bounding box intersects.
const buckets = new Map();
for (const edge of graph) {
  const minX = Math.floor(Math.min(edge.a.x, edge.b.x) - .4);
  const maxX = Math.floor(Math.max(edge.a.x, edge.b.x) + .4);
  const minY = Math.floor(Math.min(edge.a.y, edge.b.y) - .4);
  const maxY = Math.floor(Math.max(edge.a.y, edge.b.y) + .4);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const key = x + ',' + y;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(edge);
  }
}
function nearestRoad(x, y, dx, dy) {
  const candidates = buckets.get(Math.floor(x) + ',' + Math.floor(y)) || [];
  let best = null, legalMatch = null;
  for (const edge of candidates) {
    const vx = edge.b.x - edge.a.x, vy = edge.b.y - edge.a.y;
    const lengthSq = vx * vx + vy * vy;
    const t = lengthSq ? Math.max(0, Math.min(1,
      ((x - edge.a.x) * vx + (y - edge.a.y) * vy) / lengthSq)) : 0;
    const distance = Math.hypot(x - edge.a.x - vx * t, y - edge.a.y - vy * t);
    const directionDot = edge.dx * dx + edge.dy * dy;
    const directed = edge.one || edge.round ? directionDot > .35 : Math.abs(directionDot) > .35;
    const clearance = Math.min(.22, StreetGeometry.width(edge.road) / 2);
    if (distance < clearance && directed && (!legalMatch || distance < legalMatch.distance)) {
      legalMatch = { edge, distance, directionDot };
    }
    if (!best || distance < best.distance) {
      best = { edge, distance, directionDot };
    }
  }
  if (best) best.legalMatch = legalMatch;
  return best;
}
const routeResults = [];
let routeSamples = 0, withinRoadTolerance = 0, maxOffset = 0, offsetSum = 0;
let directedOneWaySamples = 0, wrongWayNearestSamples = 0;
const wrongWayExamples = [];
let samplesWithoutDirectionalMatch = 0;
const missingDirectionalExamples = [];
for (const route of routes) {
  let samples = 0, within = 0, routeMaxOffset = 0, routeOffsetSum = 0;
  const routeComponents = new Map();
  for (let i = 1; i < route.pts.length; i++) {
    const a = route.pts[i - 1], b = route.pts[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.max(1, Math.ceil(length / .25));
    const dx = (b[0] - a[0]) / (length || 1), dy = (b[1] - a[1]) / (length || 1);
    for (let j = 0; j < count; j++) {
      const t = (j + .5) / count;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const match = nearestRoad(x, y, dx, dy);
      samples++;
      if (!match) continue;
      const root = find(match.edge.a.id);
      routeComponents.set(root, (routeComponents.get(root) || 0) + 1);
      routeOffsetSum += match.distance;
      routeMaxOffset = Math.max(routeMaxOffset, match.distance);
      if (match.distance <= .2) within++;
      if (match.edge.one) {
        directedOneWaySamples++;
        if (match.directionDot < .35) {
          wrongWayNearestSamples++;
          wrongWayExamples.push({ routeId: route.id, x: +x.toFixed(3), y: +y.toFixed(3),
            edgeId: match.edge.id, sourceWayId: match.edge.sourceWayId,
            roadName: match.edge.name, roadClass: match.edge.road?.c,
            distanceTiles: +match.distance.toFixed(4), tangentDot: +match.directionDot.toFixed(3) });
        }
      }
      if (!match.legalMatch) {
        samplesWithoutDirectionalMatch++;
        if (missingDirectionalExamples.length < 25) missingDirectionalExamples.push({
          routeId: route.id, x: +x.toFixed(3), y: +y.toFixed(3),
          nearestEdgeId: match.edge.id, sourceWayId: match.edge.sourceWayId,
          roadName: match.edge.name, roadClass: match.edge.road?.c,
          distanceTiles: +match.distance.toFixed(4), tangentDot: +match.directionDot.toFixed(3)
        });
      }
    }
  }
  routeSamples += samples;
  withinRoadTolerance += within;
  offsetSum += routeOffsetSum;
  maxOffset = Math.max(maxOffset, routeMaxOffset);
  routeResults.push({
    id: route.id,
    routeNumber: route.num,
    samples,
    withinRoadTolerance: samples ? +(100 * within / samples).toFixed(2) : 0,
    meanCenterlineOffsetTiles: samples ? +(routeOffsetSum / samples).toFixed(4) : null,
    maxCenterlineOffsetTiles: +routeMaxOffset.toFixed(4),
    componentSampleCounts: [...routeComponents].map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count)
  });
}
// States are incoming edges. Node reachability alone would allow an
// illegal turn, particularly for long vehicles and one-way approaches.
function directedAccess(kind) {
  const {allowed,legalTurn,boardEdge,reachesExit}=Drivers.__roundTest();
  const states=graph.filter(e=>allowed(e,kind));
  const links=new Map(),reverse=new Map(states.map(e=>[e,[]]));
  const entries=[],exits=[],stubs=[],turnbacks=[];
  let turns=0;
  for(const e of states){
    if(!e.round&&boardEdge(e.a)&&!boardEdge(e.b))entries.push(e);
    if(boardEdge(e.b))exits.push(e);
    const next=e.b.out.filter(q=>q!==e.twin&&legalTurn(e,q,kind));
    if(!next.length&&!boardEdge(e.b)){
      if(e.b.out.includes(e.twin)&&legalTurn(e,e.twin,kind)){
        turnbacks.push(e.id);
        next.push(e.twin);
      }else stubs.push(e.id);
    }
    links.set(e,next);
    turns+=next.length;
    for(const q of next)reverse.get(q).push(e);
  }
  function visit(seeds,adjacency){
    const reached=new Set(seeds);
    for(const e of reached)for(const q of adjacency.get(e))reached.add(q);
    return reached;
  }
  const inbound=visit(entries,links),outbound=visit(exits,reverse);
  const trapped=[...inbound].filter(e=>!outbound.has(e));
  for(const e of states)if(reachesExit(e,kind)!==outbound.has(e))throw Error("exit reachability mismatch "+kind+" "+e.id);
  return {kind,edges:states.length,turns,entries:entries.length,exits:exits.length,
    reachableFromEntry:inbound.size,canReachExit:outbound.size,
    throughEdges:inbound.size-trapped.length,
    entriesWithoutExit:entries.filter(e=>!outbound.has(e)).map(e=>e.id),
    reachableWithoutExit:trapped.map(e=>e.id).sort(),
    internalDeadEnds:stubs.sort(),turnbackOnly:turnbacks.sort()};
}
return {
  directedAccess:['sedan','hatch','van','taxi','police','semi'].map(directedAccess),
  graph: {
    nodes: parent.size,
    directedEdges: graph.length,
    weakComponentCount: components.length,
    largestComponents: components.slice(0, 12),
    componentNodeCountHistogram: components.reduce((hist, component) => {
      const bin = component.nodes === 2 ? '2' : component.nodes <= 5 ? '3-5'
        : component.nodes <= 20 ? '6-20' : component.nodes <= 100 ? '21-100' : '>100';
      hist[bin] = (hist[bin] || 0) + 1;
      return hist;
    }, {})
  },
  busRoutes: {
    runs: routes.length,
    samples: routeSamples,
    withinRoadTolerance: String(withinRoadTolerance) + '/' + routeSamples,
    withinRoadTolerancePct: routeSamples ? +(100 * withinRoadTolerance / routeSamples).toFixed(3) : 0,
    meanCenterlineOffsetTiles: routeSamples ? +(offsetSum / routeSamples).toFixed(4) : null,
    maxCenterlineOffsetTiles: +maxOffset.toFixed(4),
    nearestOneWaySamples: directedOneWaySamples,
    nearestOneWaySamplesAgainstDirection: wrongWayNearestSamples,
    closestWrongWayMatches: wrongWayExamples.sort((a, b) => a.distanceTiles - b.distanceTiles).slice(0, 25),
    samplesWithoutDirectionalRoadMatch: samplesWithoutDirectionalMatch,
    firstMissingDirectionalMatches: missingDirectionalExamples,
    runsOutsideLargestComponent: routeResults.filter(route =>
      route.componentSampleCounts.some(part => part.id !== components[0]?.id)).map(route => ({
        id: route.id,
        components: route.componentSampleCounts.map(part => ({
          id: part.id,
          nodes: componentNodes.get(part.id) || 0,
          samples: part.count,
          nodePositions: componentNodes.get(part.id) <= 10
            ? componentPositions.get(part.id) || [] : []
        }))
      })),
    worstRuns: [...routeResults].sort((a, b) => a.withinRoadTolerance - b.withinRoadTolerance
      || b.maxCenterlineOffsetTiles - a.maxCenterlineOffsetTiles).slice(0, 10)
  }
};
`);

process.stdout.write(JSON.stringify(audit(), null, 2) + '\n');
