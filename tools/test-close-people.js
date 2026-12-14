'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game=path.join(__dirname,'../game');
const code=['gltf','imported-assets','close-people','actorassets'].map(n=>fs.readFileSync(path.join(game,'js',n+'.js'),'utf8')).join('\n');
const {G,A,base,detail}=new Function(code+';return {G:SofiaGltf,A:SofiaActorAssets,base:SofiaActorManifest,detail:SofiaClosePeople}')();
assert.equal(A.closeRegistry.stats().budget,18*1024*1024);
assert.deepEqual(detail.pedestrians.map(p=>[p.id,p.season]),base.pedestrians.map(p=>[p.id,p.season]));
for(const p of detail.pedestrians){
 const bytes=fs.readFileSync(path.join(game,'assets/actors',p.file));
 const raw=G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 assert(raw.idx&&raw.tris>13000&&raw.tris<=16500,p.id);
 const m=A.pedestrian(raw);
 assert.equal(m.count,3*raw.tris);
 for(const i of [0,1,123,m.count-1]){
  const j=raw.idx.data[i];
  for(const key of ['joints','weights'])assert.deepEqual(m[key].data.slice(i*4,i*4+4),raw[key].data.slice(j*4,j*4+4));
 }
 assert(m.face&&m.face.length===2,p.id);
 const eyes=A.faceFrame(m,m.palettes.idle,1);
 assert(eyes.length===204*30&&eyes.every(Number.isFinite),p.id);
 const pose=A.skinWithPalette(m,m.palettes.walk[4]);
 assert(pose.every(Number.isFinite),p.id);
 assert.equal(pose.length,m.count*10);
}
console.log('Verified detailed people',detail.pedestrians.length);
