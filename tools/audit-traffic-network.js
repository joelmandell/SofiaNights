'use strict';

/* Reproducible Phase 3 audit of the runtime road graph and bundled bus runs.
   This is diagnostic output: it never changes the generated network. */
const { prefix, code } = require('./traffic-fixture-harness');
const review=require('./transit-source-review.json');
const roadMetadataUTC=require('node:fs').readFileSync(__dirname+'/../game/js/roads.js','utf8')
  .match(/Lane and route metadata only .*?: ([0-9T:Z-]+)/)?.[1]||null;

const audit = new Function('review','roadMetadataUTC',prefix + code + String.raw`
Drivers.update(.001, null);
const graph = Drivers.__roundTest().edges;
const routes = Drivers.__busRoutes();
// Recreate the graph in another runtime so cached objects cannot hide
// unstable identifiers. Match each ID to the geometry it represents.
function identities(items, describe) {
  const ids=new Map();
  for(const item of items){
    if(item.id==null||item.id===''||ids.has(item.id))throw Error('Missing or duplicate ID '+item.id);
    ids.set(item.id,describe(item));
  }
  return [...ids].sort(([a],[b])=>String(a).localeCompare(String(b)));
}
const identity={
  nodes:identities(new Set(graph.flatMap(e=>[e.a,e.b])),n=>[n.x,n.y]),
  edges:identities(graph,e=>[e.a.id,e.b.id,e.sourceWayId]),
  buses:identities(routes,r=>[r.num,r.pts]),
  rail:identities(Trams.routes,r=>[r.num,r.paths.map(p=>p.pts)])
};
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
// Retain every possible predecessor at ambiguous junctions. Between
// samples permit short intermediate edges only within the sample gap
// plus endpoint projection tolerance. Never jump between crossing ways.
const {allowed,legalTurn}=Drivers.__roundTest();
function connected(prev, next, kind, budget) {
  if(prev.edge===next.edge)return next.s>=prev.s-1e-6&&next.s-prev.s<=budget;
  const left=budget-(prev.edge.len-prev.s)-next.s;
  if(left<0)return false;
  const best=new Map([[prev.edge,0]]);
  const queue=[prev.edge];
  for(const e of queue){
    for(const q of e.b.out){
      if(!legalTurn(e,q,kind))continue;
      if(q===next.edge)return true;
      const d=best.get(e)+q.len;
      if(d<=left&&d<(best.get(q)??Infinity)){
        best.set(q,d);
        queue.push(q);
      }
    }
  }
  return false;
}
const gaps=[],relationGaps=[],gradeGaps=[],gradeRuns=[];
function advance(state,options,step,route,samples,x,y,failures){
  const viable=state.previous?.length?options.filter(q=>{
    const prev=state.previous.find(p=>
      connected(p,q,route.kind,(step+state.step)/2+p.distance+q.distance+1e-6));
    if(state.trace)q.prev=prev;
    return !!prev;
  }):options;
  if(!viable.length)failures.push({run:route.id,kind:route.kind,sample:samples,x,y,
    from:state.previous?.map(p=>p.edge.id)||[],to:options.map(p=>p.edge.id)});
  // Restart after a gap to expose independent failures downstream.
  state.previous=viable.length?viable:options;
  state.step=step;
}
// A lane taper can be closer in plan to another carriageway. Start with
// the same directed relation candidates and additionally require the
// simulated centre, heading and level to fit that road. We still report
// the raw planar walk and every gap separately. Full-body clearance is
// tested at the Skobelev entrance in test-skobelev-portal.js.
function gradeOptions(route,i,t,candidates){
  const s=route.cum[i-1]+t*(route.cum[i]-route.cum[i-1]);
  const p=Drivers.placeBus({r:route,kind:route.kind,s,dir:1,bay:0});
  const matches=[];
  for(const q of candidates){
    const e=q.edge,x=p.x-e.a.x,y=p.y-e.a.y;
    const along=Math.max(0,Math.min(e.len,x*e.dx+y*e.dy));
    const offset=Math.hypot(x-along*e.dx,y-along*e.dy);
    if(StreetGeometry.underground(e.road)===!!p.underground&&
       e.dx*p.ux+e.dy*p.uy>.35&&offset<StreetGeometry.width(e.road)/2)
      matches.push({...q,offset});
  }
  return matches.sort((a,b)=>a.distance-b.distance);
}
// Report one complete directed walk on the shifted runs. Choosing the
// nearest candidate at each sample could splice unrelated approaches.
function gradeTrace(grade,samples){
  const spans=[];
  let sample=samples;
  for(let q=grade.previous?.[0];q;q=q.prev){
    let span=spans.at(-1);
    if(!span||span.edge!==q.edge.id){
      span={edge:q.edge.id,underground:StreetGeometry.underground(q.edge.road),
        last:sample-1,maxRelationOffsetTiles:0,maxCentreOffsetTiles:0};
      spans.push(span);
    }
    span.first=--sample;
    span.maxRelationOffsetTiles=Math.max(span.maxRelationOffsetTiles,q.distance);
    span.maxCentreOffsetTiles=Math.max(span.maxCentreOffsetTiles,q.offset);
  }
  return sample===0?spans.reverse():[];
}
function nearestRoad(x, y, dx, dy, kind, options) {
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
    if(distance<clearance&&directionDot>.35&&allowed(edge,kind))options.push({edge,s:t*edge.len,distance});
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
  const lane={},relation={},grade={trace:!!route.relationPoints};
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
      const options=[],step=length/count;
      const match = nearestRoad(x,y,dx,dy,route.kind,options);
      advance(lane,options,step,route,samples,x,y,gaps);
      let candidates=options,relationStep=step;
      if(route.relationPoints){
        const [ax,ay]=route.relationPoints[i-1],[bx,by]=route.relationPoints[i];
        const d=Math.hypot(bx-ax,by-ay),rx=ax+t*(bx-ax),ry=ay+t*(by-ay);
        candidates=[];
        relationStep=d/count;
        nearestRoad(rx,ry,(bx-ax)/d,(by-ay)/d,route.kind,candidates);
        advance(relation,candidates,relationStep,route,samples,rx,ry,relationGaps);
      }else advance(relation,options,step,route,samples,x,y,relationGaps);
      advance(grade,gradeOptions(route,i,t,candidates),relationStep,route,samples,x,y,gradeGaps);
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
  if(grade.trace)gradeRuns.push({run:route.id,relation:route.sourceRelationId,
    samples,spans:gradeTrace(grade,samples)});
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
// Follow ring edges across OSM way boundaries. With south-positive y,
// a counterclockwise ring has negative signed area.
function roundabouts(){
  const pending=new Set(graph.filter(e=>e.round)),groups=[];
  while(pending.size){
    const edges=[pending.values().next().value];
    pending.delete(edges[0]);
    for(const edge of edges)for(const n of [edge.a,edge.b]){
      for(const other of [...n.incoming,...n.out])if(pending.delete(other))edges.push(other);
    }
    const nodes=new Set(edges.flatMap(e=>[e.a,e.b]));
    const gaps=[...nodes].filter(n=>n.incoming.filter(e=>e.round).length!==1||
      n.out.filter(e=>e.round).length!==1);
    const area=edges.reduce((a,e)=>a+e.a.x*e.b.y-e.b.x*e.a.y,0)/2;
    // A closed loop can still be isolated from the driving network.
    // Report directed connections separately from ring orientation.
    const connections=key=>[...nodes].flatMap(n=>n[key].filter(e=>!e.round&&!e.closed).map(e=>e.id)).sort();
    groups.push({edges:edges.map(e=>e.id).sort(),irregularNodes:gaps.map(n=>n.id).sort(),
      approaches:connections('incoming'),departures:connections('out'),
      orientation:gaps.length?'unresolved':Math.abs(area)<1e-8?'degenerate':
        area<0?'counterclockwise':'clockwise'});
  }
  return groups;
}

// Reviewed in the 2026-12-09 Bulgaria extract, © OpenStreetMap contributors,
// ODbL. Only report known shared nodes. Proximity cannot establish a join.
function reviewedEndpoints(){
  const roads=new Map(SOFIA_ROADS.map(way=>[way.i,way]));
  return [
    [125290062,276767618,603512959],
    [6304355074,685562224,1239365075],
    [11366269640,1225654671,1225654668],
    [11453825143,1234144805,22893221],
    [11512178739,1248250644,1239220395]
  ].map(([nodeId,from,to])=>{
    const a=roads.get(from)?.p.at(-1),b=roads.get(to)?.p[0];
    const entry=graph.find(e=>e.sourceWayId===String(from)&&e.b.x===a?.[0]&&e.b.y===a?.[1]);
    const exit=graph.find(e=>e.sourceWayId===String(to)&&e.a.x===b?.[0]&&e.a.y===b?.[1]);
    return {nodeId,from,to,projectedEnd:a,projectedStart:b,
      gapTiles:a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):null,
      sameGraphNode:entry&&exit?entry.b===exit.a:null};
  });
}

// Inspect the original ordered OSM members independently of the two
// projected graph walks above. This never approves a road turn, inserts
// an edge or removes a gap from either continuity report.
function sourceReview(){
  const roads=new Map(SOFIA_ROADS.map(way=>[way.i,way]));
  const verified=[],unresolved=[],gradeMismatches=[];
  // The simplified runtime snapshot dropped these three endpoint
  // fractions. Accept only the reviewed pair or an exact source point.
  const simplified={276767618:[58.52,78.26],1234144805:[54.15,24.88],1248250644:[24.57,30.84]};
  const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
  for(const gap of gaps){
    const r=routes.find(t=>t.id===gap.run);
    const relationGap=relationGaps.some(q=>q.run===gap.run&&q.sample===gap.sample);
    const row={run:gap.run,sample:gap.sample,relation:r.sourceRelationId};
    let found=false;
    for(const fragment of review.relations){
      if(review.timestamp!==roadMetadataUTC||fragment.id!==r.sourceRelationId||
         fragment.line!==r.num||fragment.mode!==r.kind)continue;
      const edges=[],nodes=[];
      let ok=true,last;
      for(const id of fragment.ways){
        const osm=review.ways[Math.abs(id)],road=roads.get(Math.abs(id));
        if(!osm||!road||osm.one!==!!road.o||osm.layer!==(road.layer??0)||
           osm.tunnel!==!!road.tunnel||road.bridge||id<0&&osm.one||
           !same(road.p[0],review.points[osm.start])||
           !(same(road.p.at(-1),review.points[osm.end])||same(road.p.at(-1),simplified[road.i]))){
          ok=false;break;
        }
        const start=id<0?osm.end:osm.start;
        if(last!==undefined){
          if(start!==last){ok=false;break;}
          nodes.push(start);
        }
        last=id<0?osm.start:osm.end;
        edges.push('osm:'+Math.abs(id)+':segment:0:'+(id<0?'reverse':'forward'));
      }
      if(!ok||!edges.length)continue;
      const at=edges.findIndex(id=>gap.from.includes(id));
      // Include short intervening links even when both the link and
      // its exit qualify as projected matches at the next sample.
      const to=edges.findLastIndex(id=>gap.to.includes(id));
      if(relationGap&&at>=0&&to>at){
        verified.push({...row,member:fragment.member+at,ways:fragment.ways.slice(at,to+1),
          sharedNodes:nodes.slice(at,to)});
        found=true;
        break;
      }
      // The shifted lane at Skobelev projects onto a parallel surface
      // road. Only the original tunnel sequence is supported by OSM.
      if(!relationGap&&r.relationPoints&&at<0&&to>0&&
         gap.from.some(id=>id==='osm:157725694:segment:0:forward')&&
         review.ways[Math.abs(fragment.ways[to])].tunnel&&
         !review.ways[Math.abs(fragment.ways[to-1])].tunnel&&
         StreetGeometry.busTunnels(r).length===1){
        gradeMismatches.push({...row,member:fragment.member,ways:fragment.ways,
          portalNode:nodes[to-1]});
        found=true;
        break;
      }
    }
    if(!found)unresolved.push(row);
  }
  return {source:review.source,timestamp:review.timestamp,verified,gradeMismatches,unresolved};
}

// Enumerate projected intersections once per physical segment pair.
// Projection alone cannot prove an at-grade crossing or a signal.
function railIntersections(){
  const matches=[];
  for(const e of graph){
    if(e.direction!=='forward')continue;
    const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y;
    for(const [index,[a,b,lines]] of TRAM_RAILS.entries()){
      const vx=b[0]-a[0],vy=b[1]-a[1],det=dx*vy-dy*vx;
      if(Math.abs(det)<1e-9)continue;
      const x=a[0]-e.a.x,y=a[1]-e.a.y;
      const t=(x*vy-y*vx)/det,u=(x*dy-y*dx)/det;
      if(t< -1e-8||t>1+1e-8||u< -1e-8||u>1+1e-8)continue;
      matches.push({edge:e.id,railIndex:index,lines,x:+(e.a.x+t*dx).toFixed(4),
        y:+(e.a.y+t*dy).toFixed(4),layer:e.road.layer??null,
        underground:!!StreetGeometry.underground(e.road)});
    }
  }
  return matches;
}

function stopCoverage(markers,runs,rail=false){
  const missing=[],invalid=[],duplicates=[],aliases=[];
  let pairs=0,events=0;
  const ids=new Set();
  for(const run of runs){
    if(!run.id||ids.has(run.id))duplicates.push(run.id);
    ids.add(run.id);
    for(const [i,s] of run.stops.entries()){
      events++;
      if(![s.x,s.y,s.s].every(Number.isFinite)||s.s<0||s.s>run.len+1e-6||
        (i&&s.s<run.stops[i-1].s))invalid.push({run:run.id,index:i});
    }
  }
  for(const st of markers){
    if(st.x<0||st.y<0||st.x>GRID||st.y>GRID)continue;
    for(const num of st.nums){
      pairs++;
      const line=num==='Х50'?'X50':String(num);
      const events=runs.filter(r=>String(r.num)===line).flatMap(r=>r.stops);
      const record={num,x:st.x,y:st.y,name:st.n};
      if(events.some(s=>s.x===st.x&&s.y===st.y))continue;
      if(rail&&events.some(s=>s.n===st.n&&Math.hypot(s.x-st.x,s.y-st.y)<.36))
        aliases.push(record);
      else missing.push(record);
    }
  }
  return {runs:runs.length,events,invalid,duplicates,pairs,aliases,missing};
}

const railPairs=railIntersections();
const networkSources=Drivers.networkSources();
identity.controllers=identities(networkSources.controllers,s=>[s.x,s.y,s.approaches,s.observations]);
const classifications={};
for(const e of graph){
  const key=[e.road.c,e.road.laneSource||'unknown',e.round?'ring':e.one?'one-way':'two-way',e.lanes].join('/');
  classifications[key]=(classifications[key]||0)+1;
}
return {
  identity, classifications, networkSources,
  roundabouts:roundabouts(),
  projectedRailPairs:{total:railPairs.length,underground:railPairs.filter(p=>p.underground).length,matches:railPairs},
  stopCoverage:{
    road:stopCoverage(SOFIA_BUS_STOPS,routes),
    rail:stopCoverage(TRAM_STOPS,Trams.routes.flatMap(r=>r.paths.map((p,i)=>({
      id:r.id+':'+i,num:r.num,stops:p.stops,len:p.len}))),true)
  },
  directedAccess:['sedan','hatch','van','taxi','police','semi','bus','trolleybus'].map(directedAccess),
  graph: {
    reviewedEndpoints: reviewedEndpoints(),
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
    sourceReview:sourceReview(),
    gradeContinuity:{runs:routes.length,samples:routeSamples,shiftedRuns:gradeRuns,
      runsWithGaps:new Set(gradeGaps.map(g=>g.run)).size,gaps:gradeGaps},
    relationContinuity:{runsWithGaps:new Set(relationGaps.map(g=>g.run)).size,gaps:relationGaps},
    continuity:{runsWithGaps:new Set(gaps.map(g=>g.run)).size,gaps},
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

// Run the edit in a separate world after collecting the baseline. A
// connector can admit sedans without being suitable for scheduled buses.
const paintedAccess = new Function(prefix + code + String.raw`
const g=new Game(),renderer=Object.assign(Object.create(Renderer.prototype),{g,peds:[],_pg:null});
Drivers.update(0,renderer);
const {edges,legalTurn}=Drivers.__roundTest();
const original=new Set(edges.filter(e=>!e.closed).map(e=>e.id));
if(!g.paint('road',56,42,true).ok)throw Error('Missing 6-ti Septemvri edit fixture');
Drivers.update(0,renderer);
const active=Drivers.__roundTest().edges.filter(e=>!e.closed);
const ids=new Set(active.map(e=>e.id));
const added=active.filter(e=>!original.has(e.id));
const transitions={};
for(const kind of ['sedan','semi','bus','trolleybus']){
  const {allowed}=Drivers.__roundTest();
  const movements=[];
  for(const a of active){
    if(!allowed(a,kind))continue;
    for(const b of a.b.out){
      if(!!a.custom===!!b.custom||!legalTurn(a,b,kind))continue;
      movements.push([a.id,b.id]);
    }
  }
  transitions[kind]=movements;
}
const paintedSources=Drivers.networkSources().roads.filter(r=>r.geometry==='player'&&ids.has(r.id));
return {cell:[56,42],paintedSources,added:added.map(e=>e.id),removed:[...original].filter(id=>!ids.has(id)),transitions};
`);

const results=audit(review,roadMetadataUTC);
require('node:assert/strict').deepEqual(results.identity,audit(review,roadMetadataUTC).identity);
results.repeatableIds=Object.fromEntries(Object.entries(results.identity).map(([k,v])=>[k,v.length]));
delete results.identity;
results.paintedAccess=paintedAccess();
results.sources={
  mappedRoadGeometryDate:null,
  roadMetadataUTC,
  tramGeometryDate:null,
  turnRestrictions:'Runtime legalTurn simulation rules. No OSM restriction relations in the bundled graph.',
  restrictionRelations:results.networkSources.restrictionRelations,
  signalTiming:'Simulated'
};
if(require.main===module)process.stdout.write(JSON.stringify(results, null, 2) + '\n');
module.exports=results;
