#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const E=new Function(fs.readFileSync(path.join(__dirname,'../game/js/environmentassets.js'),'utf8')+'\nreturn SofiaEnvironment;')();
const ids=new Set();
for(const [group,make] of [[E.plants,E.vegetation],[E.furniture,E.street]]){
 for(const [kind,rows] of Object.entries(group))for(let i=0;i<rows.length;i++){
  const a=make(kind,i,true),b=make(kind,i,false);
  assert(!ids.has(a.id));ids.add(a.id);assert.equal(a.id,b.id);assert.deepEqual(a,make(kind,i+rows.length,true));
  assert(a.shapes.length>=b.shapes.length&&b.shapes.length>0&&a.shapes.length<=24);
  for(const asset of [a,b]){
   const m=E.mesh(asset);assert(m.triangles>0&&m.triangles<=2500&&m.vertices.every(Number.isFinite));
   assert.equal(E.mesh(asset),m);
   for(let j=0;j<m.vertices.length;j+=10){assert(m.vertices[j+1]>=0);assert(Math.abs(Math.hypot(...m.vertices.subarray(j+3,j+6))-1)<1e-5);}
  }
  for(const s of [...a.shapes,...b.shapes]){
   assert(['sphere','cylinder','cone','box','branch'].includes(s.shape));
   assert(s.args.every(x=>typeof x==='number'?Number.isFinite(x):/^#[0-9a-f]{6}$/i.test(x)));
   if(s.shape==='box')assert(s.args[0]<s.args[2]&&s.args[1]<s.args[3]&&s.args[4]<s.args[5]);
  }
 }
}
assert.equal(ids.size,60);assert.equal(E.vegetation('constructor',0),null);
const seasons=[0,1,2,3],treeAssets=seasons.map(season=>E.vegetation('tree',2,true,season));
assert(treeAssets.every(a=>a.id===treeAssets[0].id),'season changed the stable tree recipe ID');
assert.deepEqual(treeAssets.map(a=>a.season),seasons,'deciduous tree lost its requested season');
assert(treeAssets.slice(0,3).every(a=>a.shapes.some(s=>s.shape==='sphere')),'leafy season lost the tree canopy');
assert(!treeAssets[3].shapes.some(s=>s.shape==='sphere')&&treeAssets[3].shapes.some(s=>s.shape==='branch'),'winter tree is not bare branching geometry');
const treeModels=treeAssets.map(E.mesh);
assert.equal(new Set(treeModels).size,4,'deciduous mesh cache aliased seasonal geometry');
assert(treeModels.every(m=>m.id===treeModels[0].id&&m.triangles<=2500&&m.vertices.every(Number.isFinite)),'seasonal tree mesh lost stable identity, limits or finite geometry');
for(let i=0;i<treeModels[3].vertices.length;i+=10)assert(Math.abs(Math.hypot(...treeModels[3].vertices.subarray(i+3,i+6))-1)<1e-5,'winter branch has an invalid normal');
const pineAssets=seasons.map(season=>E.vegetation('pine',1,true,season)),pineModels=pineAssets.map(E.mesh);
assert(pineAssets.every(a=>a.season===1),'evergreen pine received a seasonal foliage state');
assert(pineModels.every(m=>m===pineModels[0]),'evergreen pine did not reuse its season-independent mesh');
for(const kind of ['tree','chestnut','bush']){
 const colorSignatures=seasons.map(season=>E.vegetation(kind,0,true,season).shapes.map(s=>s.args.join(',')).join('|'));
 assert(new Set(colorSignatures).size>=3,`${kind} lacks spring/summer/autumn variation`);
}
const worldHarness=require('./traffic-fixture-harness');
const gameSeasons=new Function(worldHarness.prefix+worldHarness.code+`
const g=new Game(),rows=[];for(let i=0;i<4;i++){g.t=i*1200;rows.push(g.season());}g.t=4799.999;const before=g.season();g.t=4800;const after=g.season();return {rows,before,after,turn:g.turn,res:g.res};`)();
assert.deepEqual(gameSeasons.rows,seasons,'game calendar does not expose spring/summer/autumn/winter in order');
assert.equal(gameSeasons.before,3);assert.equal(gameSeasons.after,0,'season did not wrap at the existing calendar boundary');
assert.equal(gameSeasons.turn,1,'season sampling advanced the turn economy');
console.log('Environment contracts passed: 18 vegetation and 42 furniture recipes, four stable foliage seasons and evergreen cache reuse');
