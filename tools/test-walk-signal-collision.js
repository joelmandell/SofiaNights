'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=process.env.SOFIA_TEST_ROOT||path.resolve(__dirname,'..');
const {prefix,code:baseCode}=require(path.join(ROOT,'tools/traffic-fixture-harness'));
const render=fs.readFileSync(path.join(ROOT,'game/js/render.js'),'utf8');
const env=fs.readFileSync(path.join(ROOT,'game/js/environmentassets.js'),'utf8');
const walk=fs.readFileSync(path.join(ROOT,'game/js/walk.js'),'utf8');
function load(renderSource=render){return new Function(prefix+env+baseCode.replace(render,renderSource)+walk+`return {Game,Renderer,Drivers,WalkCamera,WorldScale,StreetGeometry,RailGeometry};`)();}
const {Game,Renderer,Drivers,WalkCamera,WorldScale,StreetGeometry,RailGeometry}=load();
const g=new Game(),r=Object.create(Renderer.prototype);Object.assign(r,{g,peds:[],cars:[],networkTrams:[],tram:{}});
const radius=.014;let chosen=null;
outer:for(const signal of Drivers.signals)for(const h of signal.heads||[]){
  for(let i=0;i<24;i++)for(const d of [.10,.13,.18,.24,.32]){
    const a=i*Math.PI/12,x=h.x+Math.cos(a)*d,y=h.y+Math.sin(a)*d;
    if(!r.walkableDisc(x,y,WorldScale.walkingRadius)||r.onCarriageway(x,y)||r.onTrack(x,y)||!r.walkPropDisc(x,y,WorldScale.walkingRadius)||r.vehicleAt(x,y,WorldScale.walkingRadius))continue;
    chosen={head:h,start:[x,y]};break outer;
  }
}
assert(chosen,'no accessible sidewalk approach to a generated traffic signal post');
function world(renderer){return {walkable:(x,y)=>renderer.walkable(x,y),walkableDisc:(x,y,r)=>renderer.walkableDisc(x,y,r),walkPropDisc:(x,y,r)=>renderer.walkPropDisc(x,y,r),vehicleAt:()=>false,frontage:(x,y)=>StreetGeometry.frontage(x,y),onCarriageway:(x,y)=>renderer.onCarriageway(x,y),onTrack:(x,y)=>renderer.onTrack(x,y)};}
function run(renderSource){
  const {Game:G,Renderer:RC,Drivers:D,WalkCamera:WC,WorldScale:WS}=load(renderSource),game=new G(),renderer=Object.create(RC.prototype);Object.assign(renderer,{g:game,peds:[],cars:[],networkTrams:[],tram:{}});
  const head=D.signals.flatMap(s=>s.heads||[]).find(q=>q.x===chosen.head.x&&q.y===chosen.head.y);assert(head,'deterministic signal head missing');
  const start=[chosen.start[0],chosen.start[1]],heading=Math.atan2(head.x-start[0],-(head.y-start[1])),camera=WC.create(),before={turn:game.turn,coins:game.res.coins,mats:game.res.mats,props:game.props.length};
  assert(camera.start(world(renderer),...start,heading),'safe sidewalk spawn failed');camera.manual(1);
  let overlap=false,maxStep=0,previous=camera.pose;
  for(let i=0;i<500;i++){camera.update(.05,1000+i*50);const q=camera.pose;if(Math.hypot(q.x-head.x,q.y-head.y)<radius+WS.walkingRadius-1e-9)overlap=true;maxStep=Math.max(maxStep,Math.hypot(q.x-previous.x,q.y-previous.y));previous=q;}
  assert.deepEqual({turn:game.turn,coins:game.res.coins,mats:game.res.mats,props:game.props.length},before,'camera movement mutated world/economy');
  return {game,renderer,overlap,pose:camera.pose,maxStep};
}
const sourceCheck='    const signals=typeof Drivers!==\'undefined\'?Drivers.signals:[];';
const signalLoopStart=render.indexOf('      const signalSnapshot=[];'),cacheStart=render.indexOf('      cache=this._walkPropIndex=',signalLoopStart);
assert(render.includes(sourceCheck)&&signalLoopStart>=0&&cacheStart>signalLoopStart,'signal-pole collision index block missing');
let baselineRender=render.replace(sourceCheck,'    const signals=[];');
baselineRender=baselineRender.replace('&&cache.signalSource===signals&&cache.signalSnapshot.length===signalCount','');
const checkStart=baselineRender.indexOf('    if(unchanged){let i=0;for(const signal of signals)');
const checkEnd=baselineRender.indexOf('\n    if(!unchanged){',checkStart);
assert(checkStart>=0&&checkEnd>checkStart,'signal in-place invalidation check missing');
baselineRender=baselineRender.slice(0,checkStart)+baselineRender.slice(checkEnd);
const baselineLoopStart=baselineRender.indexOf('      const signalSnapshot=[];'),baselineCacheStart=baselineRender.indexOf('      cache=this._walkPropIndex=',baselineLoopStart);
baselineRender=baselineRender.slice(0,baselineLoopStart)+baselineRender.slice(baselineCacheStart).replace(',signalSource:signals,signalSnapshot','');
const baseline=run(baselineRender),candidate=run();
assert(baseline.overlap,'baseline did not reproduce passing through signal post');
assert(!candidate.overlap&&candidate.pose.blocked,'candidate did not stop outside signal-post clearance');
assert(candidate.maxStep<=WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond*.05)+1e-6,'camera step exceeded speed-derived movement bound');

const head=chosen.head,oldX=head.x,oldIndex=r._walkPropIndex;head.x=oldX+.73;
assert(!r.walkPropDisc(head.x,head.y,WorldScale.walkingRadius),'in-place signal position update was missed');
assert.notStrictEqual(r._walkPropIndex,oldIndex,'in-place signal change retained stale index');head.x=oldX;
assert(!r.walkPropDisc(head.x,head.y,WorldScale.walkingRadius),'restored signal head was not reindexed');
const signalRecord=Drivers.signals.find(s=>(s.heads||[]).includes(head)),oldHeads=signalRecord.heads,oldListIndex=r._walkPropIndex,added={x:head.x+.73,y:head.y};
signalRecord.heads=[...oldHeads,added];assert(!r.walkPropDisc(added.x,added.y,WorldScale.walkingRadius),'added signal head was not indexed');
assert.notStrictEqual(r._walkPropIndex,oldListIndex,'signal-head list change retained stale index');signalRecord.heads=oldHeads;
assert(!r.walkPropDisc(head.x,head.y,WorldScale.walkingRadius),'removed signal head left stale index');
const spawn=WalkCamera.create();assert(spawn.start(world(r),head.x,head.y,0),'could not find a safe first-person spawn near signal');
assert(r.walkPropDisc(spawn.pose.x,spawn.pose.y,WorldScale.walkingRadius),'first-person spawn overlaps signal pole');
assert(Math.hypot(spawn.pose.x-head.x,spawn.pose.y-head.y)>=radius+WorldScale.walkingRadius-1e-6,'spawn violates signal-post clearance');
let walkableHeads=0,maxSpawnOffset=0;
for(const signal of Drivers.signals)for(const h of signal.heads||[]){
  if(!r.walkableDisc(h.x,h.y,WorldScale.walkingRadius)||r.onCarriageway(h.x,h.y)||r.onTrack(h.x,h.y))continue;
  const c=WalkCamera.create();assert(c.start(world(r),h.x,h.y,0),'could not find clear spawn at a walkable signal corner');
  assert(r.walkPropDisc(c.pose.x,c.pose.y,WorldScale.walkingRadius),'signal-corner spawn overlaps a pole');
  const d=Math.hypot(c.pose.x-h.x,c.pose.y-h.y);assert(d>=radius+WorldScale.walkingRadius-1e-6,'signal-corner spawn violates pole clearance');
  maxSpawnOffset=Math.max(maxSpawnOffset,d);walkableHeads++;
}
assert(walkableHeads>0,'no signal posts had walkable capsule terrain');
let parallel=null;for(const side of [-1,1]){
  const nx=-head.dy*side,ny=head.dx*side,start=[head.x-head.dx*.55+nx*.18,head.y-head.dy*.55+ny*.18];
  if(r.walkableDisc(...start,WorldScale.walkingRadius)&&!r.onCarriageway(...start)&&!r.onTrack(...start)&&r.walkPropDisc(...start,WorldScale.walkingRadius)){parallel={start,heading:Math.atan2(head.dx, -head.dy)};break;}
}
assert(parallel,'signal pole fixture has no clear parallel sidewalk route');
const sideCamera=WalkCamera.create();assert(sideCamera.start(world(r),...parallel.start,parallel.heading),'parallel sidewalk spawn failed');sideCamera.manual(1);
let parallelBlocked=false,parallelProgress=0;for(let i=0;i<200;i++){sideCamera.update(.05,30000+i*50);if(sideCamera.pose.blocked)parallelBlocked=true;parallelProgress=Math.hypot(sideCamera.pose.x-parallel.start[0],sideCamera.pose.y-parallel.start[1]);}
assert(!parallelBlocked&&parallelProgress>.2,'signal pole collision blocked adjacent clear sidewalk');

const render3d=fs.readFileSync(path.join(ROOT,'game/js/render3d.js'),'utf8');
assert.match(render3d,/cylinder\(h\.x,h\.y,\.014,\.40,\.014,6,SIG\.pole\)/,'collision radius no longer matches rendered signal pole');
const realSigns=StreetGeometry.signSites();let nearestSign=Infinity;
for(const signal of Drivers.signals)for(const h of signal.heads||[])for(const s of realSigns)nearestSign=Math.min(nearestSign,Math.hypot(h.x-s.x,h.y-s.y));
// Check every central approach before any painted connectors are added.
// A clear pole centre alone is insufficient at angled rail crossings.
const feet=Drivers.signals.flatMap(s=>s.heads);
// The restored UASG junction has one controller with three incoming
// approaches. The old graph split four observations across two pairs.
const uasg=Drivers.signals.filter(s=>Math.hypot(s.x-58.52,s.y-78.25)<1);
assert.equal(uasg.length,1);
assert.deepEqual(uasg[0].observations.map(p=>p.id).sort(),[2813491319,5260129421,8805302273,9654141422]);
assert.deepEqual(uasg[0].heads.map(h=>h.approachId).sort(),[
  'osm:276767618:segment:0:forward','osm:603512959:segment:0:reverse','osm:603512964:segment:0:reverse'
]);
assert.equal(feet.filter(h=>!uasg[0].heads.includes(h)).length,155);
assert.equal(feet.length,158);
for(const [i,h] of feet.entries()){
  assert(!StreetGeometry.carriageway(h.x,h.y,.045),'signal housing over carriageway');
  const track=RailGeometry.nearest(h.x,h.y);
  assert(!track||track.d>=RailGeometry.HALF_BED+.025,'signal post on rail bed');
  const pavement=[...StreetGeometry.nearby(h.x,h.y,h.x,h.y)].some(seg=>{
    if(!StreetGeometry.motorRoad(seg.r)||StreetGeometry.underground(seg.r))return false;
    const inset=StreetGeometry.distance(seg,h.x,h.y)-seg.w/2;
    return inset>=.045&&inset<=StreetGeometry.sidewalk(seg.r);
  });
  assert(pavement,'no pavement at '+h.x+','+h.y);
  for(const p of feet.slice(0,i))assert(Math.hypot(p.x-h.x,p.y-h.y)>=.12,'overlapping signal heads');
  for(const q of realSigns){
    const t=Math.max(-q.hw,Math.min(q.hw,(h.x-q.x)*q.dx+(h.y-q.y)*q.dy));
    assert(Math.hypot(h.x-q.x-t*q.dx,h.y-q.y-t*q.dy)>=.065,'signal intersects a street sign');
  }
}
const overlappingSigns=[...realSigns,{name:'synthetic overlap regression',x:head.x,y:head.y,dx:1,dy:0,hw:.3}];StreetGeometry.signSites=()=>overlappingSigns;
assert(r.walkPropDisc(head.x+.0895,head.y,WorldScale.walkingRadius),'coincident sign and signal radii were incorrectly accumulated');
assert(!r.walkPropDisc(head.x+.088,head.y,WorldScale.walkingRadius),'overlapping sign failed to preserve signal pole footprint');
StreetGeometry.signSites=()=>realSigns;
assert(nearestSign>.027,'real sign source overlaps a signal pole');
console.log('First-person signal-post collision passed:',{signalCount:Drivers.signals.length,headCount:Drivers.signals.reduce((n,s)=>n+(s.heads||[]).length,0),walkableSignalFeet:walkableHeads,maxSpawnOffset:+maxSpawnOffset.toFixed(3),nearestRealSignGap:+nearestSign.toFixed(3),coincidentSignFootprintNotSummed:true,site:{x:head.x,y:head.y},baseline:{overlap:baseline.overlap},candidate:{overlap:candidate.overlap,blocked:candidate.pose.blocked,clearance:+Math.hypot(candidate.pose.x-head.x,candidate.pose.y-head.y).toFixed(4)},parallelProgress:+parallelProgress.toFixed(3),inPlaceSignalInvalidation:true,headListInvalidation:true,spawnClear:true,economyUnchanged:true});
