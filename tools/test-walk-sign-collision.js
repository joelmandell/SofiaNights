'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=process.env.SOFIA_TEST_ROOT||path.resolve(__dirname,'..');
const {prefix,code:baseCode}=require(path.join(ROOT,'tools/traffic-fixture-harness'));
const render=fs.readFileSync(path.join(ROOT,'game/js/render.js'),'utf8');
const env=fs.readFileSync(path.join(ROOT,'game/js/environmentassets.js'),'utf8');
const walk=fs.readFileSync(path.join(ROOT,'game/js/walk.js'),'utf8');
function load(renderSource=render){return new Function(prefix+env+baseCode.replace(render,renderSource)+walk+`return {Game,Renderer,WalkCamera,WorldScale,StreetGeometry};`)();}
const {Game,Renderer,WalkCamera,WorldScale,StreetGeometry}=load();
const g=new Game(),r=Object.create(Renderer.prototype);Object.assign(r,{g,peds:[],cars:[],networkTrams:[],tram:{}});
const signs=StreetGeometry.signSites(),poleRadius=.013;let chosen=null;
for(const s of signs){
  const x=s.x+s.dx*.25,y=s.y+s.dy*.25;
  if(!r.walkableDisc(x,y,WorldScale.walkingRadius)||r.onCarriageway(x,y)||r.onTrack(x,y)||!r.walkPropDisc(x,y,WorldScale.walkingRadius)||r.vehicleAt(x,y,WorldScale.walkingRadius))continue;
  chosen={s,start:[x,y]};break;
}
assert(chosen,'no sidewalk approach to a generated sign post');
function cameraWorld(renderer){return {walkable:(x,y)=>renderer.walkable(x,y),walkableDisc:(x,y,q)=>renderer.walkableDisc(x,y,q),walkPropDisc:(x,y,q)=>renderer.walkPropDisc(x,y,q,true),vehicleAt:()=>false,frontage:(x,y)=>StreetGeometry.frontage(x,y),onCarriageway:(x,y)=>renderer.onCarriageway(x,y),onTrack:(x,y)=>renderer.onTrack(x,y)};}
function run(renderSource){
  const {Game:G,Renderer:RC,WalkCamera:WC,WorldScale:WS}=load(renderSource),game=new G(),renderer=Object.create(RC.prototype);Object.assign(renderer,{g:game,peds:[],cars:[],networkTrams:[],tram:{}});
  const source=StreetGeometry.signSites(),s=source.find(q=>q.x===chosen.s.x&&q.y===chosen.s.y);assert(s,'deterministic sign disappeared');
  const start=[s.x+s.dx*.25,s.y+s.dy*.25],camera=WC.create(),before={turn:game.turn,coins:game.res.coins,mats:game.res.mats,props:game.props.length};
  const heading=Math.atan2(s.x-start[0],-(s.y-start[1]));assert(camera.start(cameraWorld(renderer),...start,heading),'safe sidewalk spawn failed');camera.manual(1);
  let overlap=false,maxStep=0,previous=camera.pose;
  for(let i=0;i<500;i++){camera.update(.05,1000+i*50);const q=camera.pose;if(Math.hypot(q.x-s.x,q.y-s.y)<poleRadius+WS.walkingRadius-1e-9)overlap=true;maxStep=Math.max(maxStep,Math.hypot(q.x-previous.x,q.y-previous.y));previous=q;}
  assert.deepEqual({turn:game.turn,coins:game.res.coins,mats:game.res.mats,props:game.props.length},before,'camera movement mutated world/economy');
  return {game,renderer,overlap,pose:camera.pose,maxStep};
}
const signBlockStart=render.indexOf('\n      for(const s of signs){'),signBlockEnd=render.indexOf('\n      const signalSnapshot=[];',signBlockStart);
assert(signBlockStart>=0&&signBlockEnd>signBlockStart,'sign footprint index block missing; update this regression with implementation');
const baselineRender=render.slice(0,signBlockStart)+render.slice(signBlockEnd);
const baseline=run(baselineRender),candidate=run();
assert(baseline.overlap,'baseline did not reproduce passing through a sign pole');
assert(!candidate.overlap&&candidate.pose.blocked,'candidate did not stop outside sign pole clearance');
assert(candidate.maxStep<=WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond*.05)+1e-6,'camera step exceeded speed-derived movement bound');

const spawn=WalkCamera.create(),center=[chosen.s.x,chosen.s.y],world=cameraWorld(r);
assert(spawn.start(world,...center,0),'could not find a safe first-person spawn near sign');
assert(r.walkPropDisc(spawn.pose.x,spawn.pose.y,WorldScale.walkingRadius),'spawn intersects sign pole');
assert(Math.hypot(spawn.pose.x-center[0],spawn.pose.y-center[1])>=poleRadius+WorldScale.walkingRadius-1e-6,'spawn inside sign clearance');
let walkable=0,maxSpawnOffset=0;
for(const s of signs){
  if(!r.walkableDisc(s.x,s.y,WorldScale.walkingRadius)||r.onCarriageway(s.x,s.y)||r.onTrack(s.x,s.y))continue;
  const c=WalkCamera.create();assert(c.start(world,s.x,s.y,0),'failed to find a safe spawn near a walkable sign');
  assert(r.walkPropDisc(c.pose.x,c.pose.y,WorldScale.walkingRadius),'spawn overlaps generated sign pole');
  const d=Math.hypot(c.pose.x-s.x,c.pose.y-s.y);assert(d>=poleRadius+WorldScale.walkingRadius-1e-6,'spawn violates pole clearance');
  maxSpawnOffset=Math.max(maxSpawnOffset,d);walkable++;
}
assert(walkable>0,'no sign sites have walkable capsule terrain');

// Custom roads revise mutable gameplay geometry but cannot move base OSM sign
// sites. The sign index therefore stays valid; a new source array rebuilds it.
const source=StreetGeometry.signSites(),beforeIndex=r._walkPropIndex;
let painted=null;
for(let y=38;y<58&&!painted;y++)for(let x=38;x<58;x++)if(g.spotFree(x,y,1,1,false)&&g.paint('road',x,y,true).ok){painted={x,y};break;}
assert(painted,'could not create road-geometry mutation');assert.strictEqual(StreetGeometry.signSites(),source,'custom road mutation changed immutable real-street signs');
assert(r.walkPropDisc(chosen.s.x,chosen.s.y,WorldScale.walkingRadius)===false,'sign collision missing after custom road edit');
const first=source[0],oldX=first.x,oldSignIndex=r._walkPropIndex;first.x=oldX+.73;
assert(!r.walkPropDisc(first.x,first.y,WorldScale.walkingRadius),'in-place sign geometry change was missed');
assert.notStrictEqual(r._walkPropIndex,oldSignIndex,'in-place sign geometry change retained stale index');first.x=oldX;
assert(!r.walkPropDisc(first.x,first.y,WorldScale.walkingRadius),'restored sign geometry was not reindexed');
const moved=source.map(s=>({...s})),old=source[0],relocated={...old,x:old.x+.73};moved[0]=relocated;StreetGeometry.signSites=()=>moved;
assert(!r.walkPropDisc(relocated.x,relocated.y,WorldScale.walkingRadius),'new sign source did not rebuild collision index');
assert.notStrictEqual(r._walkPropIndex,beforeIndex,'new sign geometry retained a stale index');
StreetGeometry.signSites=()=>source;

const render3d=fs.readFileSync(path.join(ROOT,'game/js/render3d.js'),'utf8');
assert.match(render3d,/cylinder\(s\.x,s\.y,\.015,y\+\.015,\.013,8,pole\)/,'collision radius no longer matches rendered post');
assert.match(render3d,/walkPropDisc:\(a,b,r\)=>renderer\.walkPropDisc\(a,b,r,true\)/,'first-person renderer adapter missing prop query');
console.log('First-person street-sign collision passed:',{site:{name:chosen.s.name,x:chosen.s.x,y:chosen.s.y,poleRadius},baseline:{overlap:baseline.overlap},candidate:{overlap:candidate.overlap,blocked:candidate.pose.blocked,clearance:+Math.hypot(candidate.pose.x-chosen.s.x,candidate.pose.y-chosen.s.y).toFixed(4)},signCount:signs.length,walkableSignSpawns:walkable,maxSpawnOffset:+maxSpawnOffset.toFixed(3),customRoadRevisionPreservedStaticIndex:true,newSignSourceRebuilt:true,economyUnchanged:true});
