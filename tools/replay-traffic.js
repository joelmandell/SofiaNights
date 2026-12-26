'use strict';
// Run the production modules against the same seeded city before and after
// a routing change. Pair samples count persistent overlaps once per second.
const {prefix,code}=require('./traffic-fixture-harness');
const seconds=Number(process.argv[2]||300);
if(!Number.isInteger(seconds)||seconds<1||seconds>3600)throw Error('Use 1–3600 seconds');
// Driver choices use a deterministic integer hash independent of the
// city RNG. Vary only the spawn seed in this isolated fixture.
const seed=Number(process.argv[3]||0);
if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('Use an unsigned 32-bit seed');
const marker='seed=(i||0)*65537+serial*8191';
if(code.split(marker).length!==2)throw Error('Driver seed binding changed');
const seeded=code.replace(marker,marker+'+'+seed);
// Optional JSON lines on stderr keep each pose attached to its own ID.
// Example: node tools/replay-traffic.js 30 1 --contacts=car-bus
// Add --trace-cell=8,17 (repeatable) to focus on specific intersections.
// Include each car's longest hold when comparing a known queue across runs.
const options=process.argv.slice(4);
const denseCity=options.includes('--dense-city');
const fixture=denseCity?require('node:fs').readFileSync(require.resolve('./phase1-fixtures.js'),'utf8'):'';
// --watch-car=133 writes queue transitions as JSON lines on stderr,
// including the trams near the exit and the end of each hold.
const watchCars=new Set(options.filter(arg=>arg.startsWith('--watch-car=')).map(arg=>{
 const n=arg.slice('--watch-car='.length);
 if(!/^(?:0|[1-9][0-9]*)$/.test(n)||!Number.isSafeInteger(Number(n)))throw Error('Use --watch-car=nonnegative-integer');
 return 'car:'+n;
}));
if(watchCars.size>20)throw Error('At most 20 cars for --watch-car');
// Follow a scheduled vehicle by its full stable ID, including short waits.
// Example: --watch-bus=sim:bus:604:shape:13v2x6c:0:0
const watchBuses=new Set(options.filter(arg=>arg.startsWith('--watch-bus=')).map(arg=>{
 const id=arg.slice('--watch-bus='.length);
 if(!id||id.length>256||/\s/.test(id))throw Error('Use --watch-bus=vehicle-id');
 return id;
}));
if(watchBuses.size>20)throw Error('At most 20 buses for --watch-bus');
const allWaits=options.includes('--all-waits');
// Preserve the full-fleet stress baseline alongside production dispatch.
const rushHour=options.includes('--rush-hour');
const timed=options.includes('--calendar');
// Sample more frequently for short-lived collision investigations without
// changing the legacy once-per-second comparison or the simulation dt.
const sampleArg=options.filter(arg=>arg.startsWith('--sample-steps='));
const sampleSteps=sampleArg.length?Number(sampleArg[0].slice('--sample-steps='.length)):20;
if(sampleArg.length>1||!Number.isInteger(sampleSteps)||sampleSteps<1||sampleSteps>20)
 throw Error('Use --sample-steps=1..20');
// Inspect every 50 ms step in a half-open interval of simulation seconds
// in addition to the normal samples. For example, --dense-window=568,578
// includes times after 568 s through 578 s, preserving the regular grid.
const windows=options.filter(arg=>arg.startsWith('--dense-window='));
let denseWindow=null;
if(windows.length){
 const match=windows[0].match(/^--dense-window=(\d+),(\d+)$/);
 if(windows.length!==1||!match||Number(match[1])>=Number(match[2])||Number(match[2])>seconds)
  throw Error('Use one --dense-window=start,end within the replay, in whole seconds');
 denseWindow={start:Number(match[1]),end:Number(match[2])};
}
const summary=options.includes('--summary');
function cellsFor(flag){
 const cells=options.filter(arg=>arg.startsWith(flag+'=')).map(arg=>{
  const m=arg.slice(flag.length+1).match(/^(\d{1,2}),(\d{1,2})$/);
  if(!m||Number(m[1])>=96||Number(m[2])>=96)throw Error('Use '+flag+'=x,y within 0..95');
  return {x:Number(m[1]),y:Number(m[2])};
 });
 if(cells.length>20)throw Error('At most 20 cells for '+flag);
 return cells;
}
const watchCells=cellsFor('--watch-cell'),traceCells=cellsFor('--trace-cell');
const contacts=options.filter(arg=>arg!=='--dense-city'&&arg!=='--rush-hour'&&!arg.startsWith('--dense-window=')&&!arg.startsWith('--watch-bus=')&&!arg.startsWith('--watch-car=')&&arg!=='--all-waits'&&arg!=='--calendar'&&arg!=='--summary'&&!arg.startsWith('--sample-steps=')&&!arg.startsWith('--watch-cell=')&&!arg.startsWith('--trace-cell='));
const calendar=timed?['transit-calendar-data','transit-calendar'].map(n=>
 require('node:fs').readFileSync(require('node:path').join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n'):'';
const trace=contacts[0]?.match(/^--contacts=(car-car|car-bus|car-tram|bus-bus|bus-tram|tram-tram|all)$/)?.[1];
if(contacts.length>1||contacts.length&&!trace)throw Error('Use --contacts=all or a pair such as --contacts=car-bus');
if(traceCells.length&&!trace)throw Error('--trace-cell requires --contacts');
const run=new Function('seconds','trace','allWaits','sampleSteps','watchCells','traceCells','watchCars','watchBuses','denseWindow',prefix+calendar+'\n'+fixture+'\n'+seeded+`
const g=new Game(),R=Object.create(Renderer.prototype);
${denseCity?'densePhase1City(g);':''}
// Use the normal weekday 17:00 service and demand bands. The fixture
// sets only the starting city time and never changes production limits.
${rushHour?'g.t=(17/24-.665)*420;':''}
const city={rushHour:${rushHour},fixture:'${denseCity?"dense":"starter"}',buildings:g.buildings.length,types:new Set(g.buildings.map(b=>b.type)).size};
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
if(typeof TransitCalendar!=='undefined')TransitCalendar.sync(g);
Trams.fit(0,GRID);
const totals={},pairs={},offRoad={car:0,bus:0},samples={car:0,bus:0};
const physicalTotals={},hotspots=new Map(),activeContacts=new Map(),contactStats={};
// Count path progress independently of frame rate, including cars
// that leave before the last snapshot. Keep parked time separate.
const carDistance=new Map(),laneStops=new Map();
const cars={unique:0,peak:0,travelTiles:0,stoppedSeconds:0,parkedSeconds:0,peakStoppedInLane:0,peakLane:null};
const tickMs=new Float64Array(seconds*20);
let maxStuck=0,snapshotCount=0;
const railContacts={following:0,opposing:0,crossing:0};
const railProgress=new Map(),busProgress=new Map(),railWaitSeconds={},sectionSeconds={},queueCauseSeconds={},railEpisodes=new Map(),longRailHolds=[];
const waitingSeconds={},longest=new Map(),episodes=new Map();
function queueContext(car,p=Drivers.place(car)){
 return Drivers.nearbyVehicles(p.x,p.y,1.5,!!p.underground).filter(q=>q.actor!==car).map(q=>({
  id:q.actor.id,edge:q.actor.e?.id,next:q.actor.next?.id,lane:q.actor.lane,route:q.actor.r?.id,
  underground:!!q.p.underground,reason:q.actor.waitReason||null,along:+((q.p.x-p.x)*Math.cos(p.ang)+(q.p.y-p.y)*Math.sin(p.ang)).toFixed(3),
  lateral:+((q.p.y-p.y)*Math.cos(p.ang)-(q.p.x-p.x)*Math.sin(p.ang)).toFixed(3),
  claims:[...q.actor.junctions||[]],braking:!!q.actor.braking
 }));
}
// Retain the first stationary frame, before followers obscure the
// original approach. Do not query or renew junction reservations here.
const busEpisodes=new Map(),longBusHolds=[],roadHolds30=[],busWaitSeconds={};
function busBlocker(b){
 return (b.waitReason==='downstream'?b.approachBlockerId:
   b.waitReason==='queue'?b.queueBlockerId:null)??undefined;
}
function busWaitChanged(last,b){
 return !last||last.reason!==(b.waitReason||null)||
  last.blockerId!==busBlocker(b);
}
function busContext(b){
 const p=Drivers.placeBus(b);
 return {time:g.vt,x:p.x,y:p.y,underground:!!p.underground,route:b.r.id,s:b.s,dir:b.dir,
  blockerId:busBlocker(b),
  reason:b.waitReason||null,dwell:b.wait||0,layover:b.layover||0,transition:!!b.transitionBlocked,
  claims:[...b.junctions||[]],nearby:queueContext(b,p)};
}
const watchState=new Map();
function traceCar(c){
 const held=c.stuck>0,reason=held?(c.waitReason||'unknown'):null;
 // Snapshot stored claims without invoking activeJunction, which can
 // release them. An owner is context, not necessarily the blocker.
 const entryOwner=held?Drivers.__storedOwnerId(c.e.b):null;
 const exitOwner=held&&c.next?Drivers.__storedOwnerId(c.next.b):null;
 const last=watchState.get(c.id);
 if(!held&&!last||last&&last.reason===reason&&last.entryOwner===entryOwner&&last.exitOwner===exitOwner)return;
 if(held)watchState.set(c.id,{reason,entryOwner,exitOwner});
 else watchState.delete(c.id);
 const p=Drivers.place(c),node=c.next?.b||c.e.b;
 const rail=R.networkTrams.filter(t=>Math.hypot(t.x-node.x,t.y-node.y)<3).map(t=>({
  id:t.id,x:t.x,y:t.y,speed:t.speed,stopped:!!t.stopped,blocked:!!t.clearanceBlocked
 }));
 const signal=c.e.b.signal?Drivers.phase(c.e.b.signal,c.e.dx,c.e.dy,g.vt):null;
 const exitSignal=node.signal&&c.next?Drivers.phase(node.signal,c.next.dx,c.next.dy,g.vt):null;
 console.error(JSON.stringify({event:held?'wait':'resume',time:g.vt,id:c.id,kind:c.kind,
  edge:c.e.id,next:c.next?.id,lane:c.lane,s:c.s,seconds:c.stuck,reason,entryOwner,exitOwner,
  claims:[...c.junctions||[]],signal,exitSignal,nearby:queueContext(c,p),rail}));
}
// Only compare consecutive 50 ms steps. Sparse snapshots cannot distinguish
// a discontinuity from ordinary movement around a bend.
const motion={},priorPoses=new Map();
function sample(step){
 snapshotCount++;
 // Index each centre once. Search far enough for both padded bodies
 // and visit candidates in insertion order to preserve trace ordering.
 const cells=new Map(),groups=new Set(),candidates=[];
 let largest=0,ordinal=0;
 function add(group,kind,id,p,car){
  if(!Number.isFinite(p.ang)||!Number.isSafeInteger(Math.floor(p.x))||!Number.isSafeInteger(Math.floor(p.y)))throw Error('Invalid pose for '+id+' at '+g.vt);
  if(car.id){
   // Tram travel direction reverses at a cab change. Compare the
   // physical body axis used by the renderer, retaining a cab count.
   const sign=group==='tram'&&car.bodySign===-1?-1:1;
   const bodyAngle=p.ang+(sign<0?Math.PI:0);
   const key=kind+'|'+id,prev=priorPoses.get(key);
   const row=motion[kind]??={pairs:0,cabChanges:0,translationFlags:0,yawFlags:0,maxTiles:0,maxRadians:0};
   if(prev?.step===step-1){
    const tiles=Math.hypot(p.x-prev.x,p.y-prev.y),delta=bodyAngle-prev.ang;
    const radians=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
    row.pairs++;
    if(sign!==prev.sign)row.cabChanges++;
    // Screening thresholds, not collision or legal-speed verdicts.
    if(tiles>.12)row.translationFlags++;
    if(radians>Math.PI/4)row.yawFlags++;
    if(tiles>row.maxTiles||radians>row.maxRadians){
     const record={id,time:(step+1)/20,from:[prev.x,prev.y],to:[p.x,p.y]};
     if(tiles>row.maxTiles){row.maxTiles=tiles;row.translation=record;}
     if(radians>row.maxRadians){row.maxRadians=radians;row.rotation=record;}
    }
   }
   priorPoses.set(key,{step,x:p.x,y:p.y,ang:bodyAngle,sign});
  }
  if(group!=='tram'){
   samples[group]++;
   if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang))offRoad[group]++;
  }
  // Conservative axis bounds for the padded oriented rectangles. Keep
  // counting every pair category, but skip SAT for clearly distant poses.
  const size=VehicleGeometry.size(kind),reach=size.l+size.w+.006;
  for(const seen of groups){
   const key=seen+'-'+group;
   if(!pairs[key]){pairs[key]=new Set();totals[key]=0;}
  }
  groups.add(group);
  const radius=reach+largest;
  candidates.length=0;
  for(let x=Math.floor((p.x-radius)/2);x<=Math.floor((p.x+radius)/2);x++)
   for(let y=Math.floor((p.y-radius)/2);y<=Math.floor((p.y+radius)/2);y++){
    const bucket=cells.get(x+','+y);
    if(bucket)for(const other of bucket)candidates.push(other);
   }
  if(candidates.length>1)candidates.sort((a,b)=>a.ordinal-b.ordinal);
  for(const other of candidates){
   const key=other.group+'-'+group;
   if(Math.abs(p.x-other.p.x)>reach+other.reach||Math.abs(p.y-other.p.y)>reach+other.reach)continue;
   if(!Drivers.__vehicleFootprintsOverlap(kind,p,other.kind,other.p))continue;
   totals[key]++;
   // Separate real footprint intersections from the existing 0.006-tile
   // protective margin. Group them spatially to locate recurring defects.
   const physical=Drivers.__vehicleFootprintsOverlap(kind,p,other.kind,other.p,0);
   if(physical)physicalTotals[key]=(physicalTotals[key]||0)+1;
   const cellX=Math.floor((p.x+other.p.x)/2),cellY=Math.floor((p.y+other.p.y)/2);
   const spotKey=key+':'+cellX+','+cellY;
   const hotspot=hotspots.get(spotKey)||{pair:key,x:cellX,y:cellY,contacts:0,physical:0,actors:[]};
   hotspot.contacts++;if(physical)hotspot.physical++;
   if(hotspot.actors.length<6&&!hotspot.actors.includes(id+' / '+other.id))hotspot.actors.push(id+' / '+other.id);
   hotspots.set(spotKey,hotspot);
   const ids=group===other.group?[other.id,id].sort():[other.id,id];
   const pairId=JSON.stringify([key,...ids]);
   const episode=activeContacts.get(pairId);
   const stats=contactStats[key]||(contactStats[key]={episodes:0,longestObservedSeconds:0,physicalEpisodes:0,longestPhysicalSeconds:0});
   const start=episode?.last===snapshotCount-1?episode.start:g.vt;
   if(start===g.vt)stats.episodes++;
   // A padded near miss between two physical overlaps breaks the
   // physical episode even when the protective margins stay in contact.
   let physicalStart;
   if(physical){
    physicalStart=episode?.last===snapshotCount-1?episode.physicalStart:undefined;
    if(physicalStart===undefined){physicalStart=g.vt;stats.physicalEpisodes++;}
    stats.longestPhysicalSeconds=Math.max(stats.longestPhysicalSeconds,g.vt-physicalStart);
   }
   activeContacts.set(pairId,{last:snapshotCount,start,physicalStart});
   stats.longestObservedSeconds=Math.max(stats.longestObservedSeconds,g.vt-start);
   if((trace===key||trace==='all')&&(!traceCells.length||traceCells.some(q=>q.x===cellX&&q.y===cellY))){
    const actor=(id,kind,p,c)=>({id,kind,x:p.x,y:p.y,ang:p.ang,underground:!!p.underground,
      road:c?.e?{edge:c.e.id,next:c.next?.id,lane:c.lane,s:c.s,remaining:c.e.len-c.s,
       signal:!!c.e.b.signal,speed:Drivers.measuredSpeed(c),controllerSpeed:c.speed,cruise:c.v,wait:c.waitReason||null,stuck:c.stuck,claims:[...c.junctions||[]]}:undefined,
      bus:c?.r?{route:c.r.id,s:c.s,dir:c.dir,stop:c.stop,dwell:c.wait,reason:c.waitReason,claims:[...c.junctions||[]]}:undefined,
      rail:kind==='tram'&&c?{route:c.routeId,speed:c.speed,stopped:c.stopped,blocked:c.clearanceBlocked,leader:c.yieldingTo,at:c.at,distance:c.distance}:undefined});
    console.error(JSON.stringify({time:g.vt,pair:key,physical,cell:[cellX,cellY],actors:[actor(other.id,other.kind,other.p,other.car),actor(id,kind,p,car)]}));
   }
   if(key==='tram-tram'){
    const dot=Math.cos(p.ang-other.p.ang);
    railContacts[dot>.85?'following':dot<-.85?'opposing':'crossing']++;
   }
   pairs[key].add(JSON.stringify(ids));
  }
  const cell=Math.floor(p.x/2)+','+Math.floor(p.y/2);
  if(!cells.has(cell))cells.set(cell,[]);
  cells.get(cell).push({group,kind,id,p,reach,car,ordinal:ordinal++});
  largest=Math.max(largest,reach);
 }
 for(const c of Drivers.fleet)add('car',c.kind,c.id,Drivers.place(c),c);
 for(const b of Drivers.visibleBuses)add('bus',b.kind,b.id,Drivers.placeBus(b),b);
 R.networkTrams.forEach((t,i)=>add('tram','tram',t.id||'tram:'+i,
   {x:t.x,y:t.y,ang:Number.isFinite(t.ang)?t.ang:Math.atan2(t.dy,t.dx)},t));
 for(const [key,p] of priorPoses)if(p.step!==step)priorPoses.delete(key);
 // Retain only the previous/current sampled contacts, not historical pairs.
 for(const [id,e] of activeContacts)if(e.last!==snapshotCount)activeContacts.delete(id);
}
for(let step=0;step<seconds*20;step++){
 const tickStart=performance.now();
 if(typeof TransitCalendar!=='undefined')TransitCalendar.sync(g,.05);
 Trams.update(.05);
 R.networkTrams=Trams.list();
 let simulated;
 for(const t of R.networkTrams){
  if(t.source!=='sim')continue;
  const row=railProgress.get(t.id)||{id:t.id,distance:0,held:0,longest:0};
  // A scheduled absence breaks a queue, even when the same slot returns.
  const continuous=row.lastStep===step-1||row.lastStep==null;
  row.lastStep=step;
  row.held=t.clearanceBlocked&&t.distance===row.distance?(continuous?row.held:0)+.05:0;
  if(!row.held||!continuous)railEpisodes.delete(t.id);
  if(row.held){
   const reason=t.clearanceReason||'unclassified';
   if(!railEpisodes.has(t.id))railEpisodes.set(t.id,{id:t.id,num:t.num,x:t.x,y:t.y,
    start:(step+1)*.05,waitSeconds:{},changes:[]});
   const episode=railEpisodes.get(t.id);
   for(const table of [episode.waitSeconds,railWaitSeconds])table[reason]=(table[reason]||0)+.05;
   const last=episode.changes.at(-1),leader=t.junctionOwner||t.queueLeader||t.yieldingTo||null;
   if(reason==='rail-queue'&&(!leader||leader===t.id))throw Error('Missing tram queue leader for '+t.id);
   const section=t.railSection??null;
   let cause=null;
   if(reason==='rail-queue'){
    simulated??=new Map(R.networkTrams.filter(q=>q.source==='sim'&&q.id).map(q=>[q.id,q]));
    cause=Drivers.railWaitChain(t,simulated).cause;
    queueCauseSeconds[cause]=(queueCauseSeconds[cause]||0)+.05;
   }
   if(section)sectionSeconds[section]=(sectionSeconds[section]||0)+.05;
   if(last?.reason!==reason||last.cause!==cause||last.leader!==leader||last.section!==section)
    episode.changes.push({time:(step+1)*.05,reason,leader,section,cause});
   episode.seconds=row.held;
   if(Math.abs(row.held-60)<1e-8)longRailHolds.push(episode);
  }
  row.longest=Math.max(row.longest,row.held);
  row.distance=t.distance;
  railProgress.set(t.id,row);
 }
 g.vt=(step+1)*.05;
 Drivers.update(.05,R);
 tickMs[step]=performance.now()-tickStart;
 // Track each scheduled departure across route joins. A hold includes
 // lawful stop dwell and signals, so it is not a diagnosis of deadlock.
 for(const b of Drivers.buses){
  if(b.finishing&&b.retired&&!b.fadeRemaining&&!b.transitionBlocked)continue;
  const row=busProgress.get(b.id)||{id:b.id,distance:0,held:0,longest:0};
  const distance=b.distance||0;
  row.held=distance===row.distance?row.held+.05:0;
  // Preserve the total service hold metric. Split out inactive slots
  // so an unfilled departure is distinguishable from a traffic queue.
  const inactive=b.retired&&!b.transitionBlocked&&!(b.fadeRemaining>0);
  row.inactive=(row.inactive||0)+(inactive ? .05 : 0);
  // A retired slot may disappear entirely and reappear with the same ID.
  // Never join the two waits across that gap.
  if(row.lastStep!=null&&row.lastStep!==step-1){
   row.onRoadHold=0;
   busEpisodes.delete(b.id);
  }
  row.lastStep=step;
  row.onRoadHold=!inactive&&distance===row.distance?(row.onRoadHold||0)+.05:0;
  if(watchBuses.has(b.id)){
   const prior=busEpisodes.get(b.id),last=prior?.changes?.at(-1)||prior?.start;
   if(row.onRoadHold?busWaitChanged(last,b):prior){
    console.error(JSON.stringify({event:row.onRoadHold?'wait':inactive?'inactive':'resume',
     id:b.id,seconds:row.onRoadHold||prior.seconds,...busContext(b)}));
   }
  }
  if(!row.onRoadHold)busEpisodes.delete(b.id);
  else {
   if(!busEpisodes.has(b.id))busEpisodes.set(b.id,{id:b.id,start:busContext(b),waitSeconds:{}});
   const episode=busEpisodes.get(b.id);
   const reason=b.waitReason||'unclassified';
   for(const table of [episode.waitSeconds,busWaitSeconds])table[reason]=(table[reason]||0)+.05;
   // Capture cause transitions so a queue forming behind a blocked
   // crossing can be traced back to the leader at each change.
   const last=episode.changes?.at(-1)||episode.start;
   if(busWaitChanged(last,b)){
    (episode.changes??=[]).push(busContext(b));
   }
   episode.seconds=row.onRoadHold;
   if(!episode.atHalfMinute&&row.onRoadHold>=30-1e-8){
    episode.atHalfMinute=busContext(b);
    roadHolds30.push(episode);
   }
   if(!episode.atMinute&&row.onRoadHold>=60-1e-8){
    episode.atMinute=busContext(b);
    longBusHolds.push(episode);
   }
  }
  row.longestOnRoad=Math.max(row.longestOnRoad||0,row.onRoadHold);
  row.recovery=b.recoveryReason||b.lastRecoveryReason||null;
  row.longest=Math.max(row.longest,row.held);
  row.distance=distance;
  busProgress.set(b.id,row);
 }
 laneStops.clear();
 cars.peak=Math.max(cars.peak,Drivers.fleet.length);
 for(const c of Drivers.fleet){
  const distance=c.distance??0,previous=carDistance.get(c.id)??0;
  if(!Number.isFinite(distance)||distance<previous)throw Error('Invalid odometer for '+c.id);
  cars.travelTiles+=distance-previous;
  carDistance.set(c.id,distance);
  if(c.parking?.phase==='parked')cars.parkedSeconds+=.05;
  else if(!c.retiring&&distance===previous){
   cars.stoppedSeconds+=.05;
   // Simultaneous stationary vehicles on one directed edge and lane.
   // Separate stop lines on the same road are distinct queues.
   const key=c.e.id+'@'+c.lane,n=(laneStops.get(key)||0)+1;
   laneStops.set(key,n);
   if(n>cars.peakStoppedInLane){
    cars.peakStoppedInLane=n;cars.peakLane={edge:c.e.id,lane:c.lane,time:g.vt};
   }
  }
  if(watchCars.has(c.id))traceCar(c);
  if(!(c.stuck>0)){episodes.delete(c.id);continue;}
  // Keep the first stationary neighborhood, before the queue accumulates.
  if(!episodes.has(c.id))episodes.set(c.id,{
   since:g.vt,underground:!!Drivers.place(c).underground,initialReason:c.waitReason,claims:[...c.junctions||[]],nearby:queueContext(c)
  });
  const reason=c.waitReason||'unknown';
  waitingSeconds[reason]=(waitingSeconds[reason]||0)+.05;
  maxStuck=Math.max(maxStuck,c.stuck);
  if((longest.get(c.id)?.seconds||0)<c.stuck){
   longest.set(c.id,{id:c.id,seconds:c.stuck,reason,edge:c.e.id,at:g.vt,start:episodes.get(c.id)});
  }
 }
 const dense=denseWindow&&step>=denseWindow.start*20&&step<denseWindow.end*20;
 if(dense||step===0||(step+1)%sampleSteps===0||step+1===seconds*20)sample(step);
}
const rail=[...railProgress.values()],diagnostics=Drivers.diagnostics();
const sortedTickMs=tickMs.slice(1).sort();
const percentile=p=>sortedTickMs[Math.floor((sortedTickMs.length-1)*p)]||0;
const timingMs={startup:tickMs[0],p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:sortedTickMs.at(-1)||0};
const contactHotspots=[...hotspots.values()].sort((a,b)=>b.physical-a.physical||b.contacts-a.contacts).slice(0,20);
const watched=watchCells.map(({x,y})=>{
 const rows=[...hotspots.values()].filter(q=>q.x===x&&q.y===y);
 return {x,y,contacts:rows.reduce((n,q)=>n+q.contacts,0),physical:rows.reduce((n,q)=>n+q.physical,0),pairs:rows.map(q=>({pair:q.pair,contacts:q.contacts,physical:q.physical}))};
});
if(Object.values(railContacts).reduce((a,b)=>a+b,0)!==(totals['tram-tram']||0))throw Error('Rail contact accounting mismatch');
if(new Set(longRailHolds.map(e=>e.id)).size!==rail.filter(t=>t.longest>=60-1e-8).length)
 throw Error('Tram hold accounting mismatch');
for(const e of longRailHolds){
 const total=Object.values(e.waitSeconds).reduce((a,b)=>a+b,0);
 if(Math.abs(total-e.seconds)>1e-6)throw Error('Missing tram hold time for '+e.id);
}
const trips=[...busProgress.values()];
const heldIds=new Set(longBusHolds.map(e=>e.id));
if(heldIds.size!==trips.filter(b=>b.longestOnRoad>=60-1e-8).length)throw Error('Bus hold accounting mismatch');
const roadIds30=new Set(roadHolds30.map(e=>e.id));
if(roadIds30.size!==trips.filter(b=>b.longestOnRoad>=30-1e-8).length)throw Error('Half-minute hold accounting mismatch');
for(const e of roadHolds30){
 const total=Object.values(e.waitSeconds).reduce((a,b)=>a+b,0);
 if(Math.abs(total-e.seconds)>1e-6)throw Error('Missing bus hold time for '+e.id);
}
cars.unique=carDistance.size;
return {seconds,city,cars,buses:{waitSeconds:busWaitSeconds,departures:trips.length,
 travelTiles:trips.reduce((n,b)=>n+b.distance,0),
 inactiveSeconds:trips.reduce((n,b)=>n+b.inactive,0),
 heldOnRoad60s:trips.filter(b=>b.longestOnRoad>=60-1e-8).length,
 held30s:trips.filter(b=>b.longest>=30-1e-8).length,
 held60s:trips.filter(b=>b.longest>=60-1e-8).length,
 heldOnRoad30s:roadIds30.size,
 onRoadEpisodes30s:roadHolds30,
 longOnRoadEpisodes:longBusHolds,
 longestHolds:trips.sort((a,b)=>b.longest-a.longest).slice(0,5)},rail:{contacts:railContacts,actors:rail.length,waitSeconds:railWaitSeconds,sectionSeconds,queueCauseSeconds,longEpisodes:longRailHolds,
 travelTiles:rail.reduce((n,t)=>n+t.distance,0),
 longestHolds:rail.sort((a,b)=>b.longest-a.longest).slice(0,5)},snapshots:snapshotCount,motion,sampleSteps,totals,physicalTotals,contactStats,contactHotspots,watched,timingMs,
 unique:Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v.size])),
 samples,offRoad,maxStuck,waitingSeconds,
 longestWaits:[...longest.values()].sort((a,b)=>b.seconds-a.seconds).slice(0,allWaits?undefined:10),
 recovery:diagnostics.recovery,throughput:diagnostics.throughput};
`);
const result={seed,calendar:timed,...run(seconds,trace,allWaits,sampleSteps,watchCells,traceCells,watchCars,watchBuses,denseWindow)};
if(denseWindow)result.denseWindow=denseWindow;
if(summary){
 // Keep the measurements and the most useful locations, omit deep queue
 // context and long episode traces from the concise console result.
 const concise=e=>({id:e.id,seconds:e.seconds,start:{x:e.start.x,y:e.start.y,time:e.start.time,reason:e.start.reason},waitSeconds:e.waitSeconds});
 result.buses.longOnRoadEpisodes=result.buses.longOnRoadEpisodes.map(concise);
 result.buses.onRoadEpisodes30s=result.buses.onRoadEpisodes30s.filter(e=>!e.atMinute).map(concise);
 result.longestWaits=result.longestWaits.map(({start,...e})=>({...e,since:start?.since,initialReason:start?.initialReason}));
}
// Keep one bounded diagnostic record per line: the remote worker truncates
// long console lines, even when the overall log is not truncated.
if(summary){
 const {buses,rail,motion,contactHotspots,watched,longestWaits,...metrics}=result;
 console.log('METRICS '+JSON.stringify(metrics));
 for(const [kind,{translation,rotation,...stats}] of Object.entries(motion))
  console.log('MOTION '+JSON.stringify({kind,translation,rotation,...stats}));
 console.log('BUS '+JSON.stringify({departures:buses.departures,travelTiles:buses.travelTiles,inactiveSeconds:buses.inactiveSeconds,heldOnRoad30s:buses.heldOnRoad30s,heldOnRoad60s:buses.heldOnRoad60s,held30s:buses.held30s,held60s:buses.held60s,waitSeconds:buses.waitSeconds}));
 console.log('RAIL '+JSON.stringify({contacts:rail.contacts,actors:rail.actors,travelTiles:rail.travelTiles,waitSeconds:rail.waitSeconds,sectionSeconds:rail.sectionSeconds,queueCauseSeconds:rail.queueCauseSeconds,holds60s:rail.longEpisodes.length}));
 for(const row of watched)console.log('WATCH '+JSON.stringify(row));
 for(const row of contactHotspots)console.log('HOTSPOT '+JSON.stringify(row));
 for(const row of longestWaits)console.log('CAR HOLD '+JSON.stringify(row));
 for(const row of buses.longestHolds)console.log('BUS HOLD '+JSON.stringify(row));
 for(const row of buses.onRoadEpisodes30s)console.log('BUS HOLD30 '+JSON.stringify(row));
 for(const row of buses.longOnRoadEpisodes)console.log('BUS EPISODE '+JSON.stringify(row));
 for(const row of rail.longEpisodes)console.log('RAIL EPISODE '+JSON.stringify(row));
 for(const row of rail.longestHolds)console.log('RAIL HOLD '+JSON.stringify(row));
}else console.log(JSON.stringify(result,null,2));
