#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=process.env.SOFIA_TEST_ROOT||process.cwd();
const {prefix,code}=require(path.join(ROOT,'tools/traffic-fixture-harness'));
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const environment=read('game/js/environmentassets.js'),render=read('game/js/render.js'),walk=read('game/js/walk.js');
function load(walkSource=walk){return new Function(prefix+environment+code+walkSource+`return {Game,Renderer,WalkCamera,WorldScale,SofiaEnvironment};`)();}
const {Game,Renderer,WalkCamera,WorldScale,SofiaEnvironment}=load();
assert.equal(typeof Renderer.prototype.walkPropDisc,'function','renderer prop-footprint query missing');
const propsGame=new Game(),propsRenderer=Object.create(Renderer.prototype);propsRenderer.g=propsGame;
const plants=propsGame.props.filter(p=>p.kind==='tree'||p.kind==='chestnut');let chosen=null;
for(const p of plants){
  const variants=SofiaEnvironment.plants[p.kind],n=SofiaEnvironment.seed(p.x,p.y),recipe=variants[n%variants.length];
  const radius=recipe[3]*1.08*(p.s||1),x=p.x+.5,y=p.y+.5,offset=radius+WorldScale.walkingRadius+.04;
  if(!propsRenderer.walkableDisc(x,y+offset,WorldScale.walkingRadius)||propsRenderer.onCarriageway(x,y+offset)||propsRenderer.onTrack(x,y+offset))continue;
  if(plants.some(q=>q!==p&&Math.hypot(q.x-p.x,q.y-p.y)<1.1))continue;
  chosen={p,radius,start:[x,y+offset],heading:0};break;
}
assert(chosen,'no isolated seeded tree canopy fixture with safe approach');
function run(walkSource){
  const {Game:G,Renderer:RClass,WalkCamera:WC,WorldScale:WS}=load(walkSource),g=new G(),r=Object.create(RClass.prototype);r.g=g;r.peds=[];r.cars=[];r.networkTrams=[];r.tram={};
  const world={walkable:(x,y)=>r.walkable(x,y),walkableDisc:(x,y,q)=>r.walkableDisc(x,y,q),walkPropDisc:(x,y,q)=>r.walkPropDisc(x,y,q),vehicleAt:()=>false,frontage:()=>null,onCarriageway:(x,y)=>r.onCarriageway(x,y),onTrack:(x,y)=>r.onTrack(x,y)};
  const prop=g.props.find(q=>q.x===chosen.p.x&&q.y===chosen.p.y&&q.kind===chosen.p.kind);assert(prop,'deterministic prop missing in replay');
  const camera=WC.create(),before={turn:g.turn,coins:g.res.coins,mats:g.res.mats,props:g.props.length};
  assert(camera.start(world,...chosen.start,chosen.heading),'camera safe approach spawn failed');camera.manual(1);
  let overlap=false,maxStep=0,previous=camera.pose;
  for(let i=0;i<500;i++){camera.update(.05,1000+i*50);const q=camera.pose;if(Math.hypot(q.x-(prop.x+.5),q.y-(prop.y+.5))<chosen.radius+WS.walkingRadius-1e-9)overlap=true;maxStep=Math.max(maxStep,Math.hypot(q.x-previous.x,q.y-previous.y));previous=q;}
  const after={turn:g.turn,coins:g.res.coins,mats:g.res.mats,props:g.props.length};assert.deepEqual(after,before,'camera motion changed world/economy state');
  return {overlap,pose:camera.pose,maxStep,economyUnchanged:true};
}
const baselineWalk=walk.replace(/\s*if\(world\.walkPropDisc&&!world\.walkPropDisc\(a,b,r\)\)return 'prop';\n/,'\n');
assert.notEqual(baselineWalk,walk,'cannot construct no-prop-collision baseline');
const baseline=run(baselineWalk),candidate=run(walk);
assert(baseline.overlap,'baseline no longer reproduces tree-canopy penetration');
assert(!candidate.overlap&&candidate.pose.blocked,'candidate failed to stop before the generated canopy');
assert(candidate.maxStep<=WorldScale.toTiles(WorldScale.manualWalkMetresPerSecond*.05)+1e-6,'camera step exceeded the speed-derived movement sampling bound');
const center={x:chosen.p.x+.5,y:chosen.p.y+.5};
assert(!propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'tree canopy center was not recognized');
const oldX=chosen.p.x;chosen.p.x=oldX+1;assert(!propsRenderer.walkPropDisc(oldX+1.5,center.y,WorldScale.walkingRadius),'in-place move did not reindex the prop');
assert(propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'in-place move left a stale prop footprint');chosen.p.x=oldX;
assert(!propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'restored prop failed to rebuild its footprint');
const propSlot=propsGame.props.indexOf(chosen.p);assert(propSlot>=0,'selected prop disappeared before null-slot check');propsGame.props[propSlot]=null;
assert(propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'null prop slot retained stale footprint');const nullCache=propsRenderer._walkPropIndex;
assert(propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius)&&propsRenderer._walkPropIndex===nullCache,'unchanged null slot rebuilt index on every query');
propsGame.props[propSlot]=chosen.p;assert(!propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'non-null insertion after null slot failed to rebuild');
const spawnWorld={walkable:(x,y)=>propsRenderer.walkable(x,y),walkableDisc:(x,y,r)=>propsRenderer.walkableDisc(x,y,r),walkPropDisc:(x,y,r)=>propsRenderer.walkPropDisc(x,y,r),vehicleAt:()=>false,frontage:()=>null};
const spawned=WalkCamera.create();assert(spawned.start(spawnWorld,center.x,center.y,0),'camera could not find a clear spawn near a prop');
assert(propsRenderer.walkPropDisc(spawned.pose.x,spawned.pose.y,WorldScale.walkingRadius),'camera spawned inside the tree canopy');
assert(Math.hypot(spawned.pose.x-center.x,spawned.pose.y-center.y)>=chosen.radius+WorldScale.walkingRadius-1e-6,'spawn pose overlaps canopy clearance');
propsGame.save();const restored=new Game();assert(restored.load(),'existing save failed to reload');
const restoredRenderer=Object.create(Renderer.prototype);restoredRenderer.g=restored;
assert(restored.props.some(p=>p.x===chosen.p.x&&p.y===chosen.p.y&&p.kind===chosen.p.kind),'save/load changed deterministic prop placement');
assert(!restoredRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'reloaded game lost derived prop collision');
const oldProps=propsGame.props;propsGame.props=oldProps.filter(p=>p!==chosen.p);assert(propsRenderer.walkPropDisc(center.x,center.y,WorldScale.walkingRadius),'array replacement did not invalidate the index');
const render3d=read('game/js/render3d.js');
assert.match(render,/worldToScreen\(p\.x\+\.5,p\.y\+\.5,0\)/,'2D prop center changed');
assert.match(render3d,/x = p\.x \+ \.5, z = p\.y \+ \.5/,'3D prop center changed');
assert.match(render3d,/vegetation\(p\.kind,SofiaEnvironment\.seed\(p\.x,p\.y\)/,'3D prop seed diverged from shared deterministic seed');
assert.match(render3d,/walkPropDisc:\(a,b,r\)=>renderer\.walkPropDisc\(a,b,r\)/,'first-person adapter did not pass collision query');
console.log('First-person prop collision contract passed:',{prop:{kind:chosen.p.kind,x:chosen.p.x,y:chosen.p.y,radius:chosen.radius},baseline,candidate,spawnClear:true,saveLoadProps:restored.props.length,arrayReplacement:true,inPlaceChanges:true,nullSlotMutation:true,sharedRenderCenters:true});
