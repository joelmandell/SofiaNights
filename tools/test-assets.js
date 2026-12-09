#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game');
const code=['assets','gltf'].map(n=>fs.readFileSync(path.join(root,'js',n+'.js'),'utf8')).join('\n');
const {SofiaAssets:A,SofiaGltf:G}=new Function(code+'\nreturn {SofiaAssets,SofiaGltf};')();
assert.equal(Object.keys(A.landmarkFiles).length,24);
const modelDir=path.join(root,'assets','models');
for(const [type,file] of Object.entries(A.landmarkFiles)){
  assert.equal(A.modelFile(type),file);
  const bytes=fs.readFileSync(path.join(modelDir,file));
  const b=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const m=G.parse(b);
  assert(m.tris>0&&m.count>0&&m.size[0]>0&&m.size[2]>0,type);
  assert.throws(()=>G.parse(b.slice(0,b.byteLength-1)),/length/);
  const bad=b.slice(0);new DataView(bad).setUint32(4,1,true);
  assert.throws(()=>G.parse(bad),/glb 2.0/);
}
assert.equal(A.modelFile('constructor'),null);
assert.equal(A.shop('toString',1),null);
const styles=[0,1,2].map(i=>A.shop('bakery',i));
assert.equal(new Set(styles.map(s=>s.id)).size,3);
assert.equal(new Set(styles.map(s=>s.shape)).size,3);
for(let id=-50;id<100;id++){
  const s=A.shop('bakery',id);
  assert.deepEqual(s,A.shop('bakery',id+3));
  assert(s.width>0&&s.width<=.86&&s.depth>0&&s.depth<=.66);
  assert.equal(s.trim,A.shopStyles.bakery.trim);
}
assert.equal(A.shop('cafe',1),A.shopStyles.cafe);
console.log('Asset contracts passed: 24 shipped GLBs and 3 stable bakery variants');

for(const style of [...Object.values(A.shopStyles),...styles])for(const extra of [0,.04,.08]){
 const m=A.facadeMetrics(style.h+extra);
 assert(m.doorTop-m.doorBottom>.245);
 assert(m.canopyLower-.015>=m.doorTop-1e-8);
 assert(m.canopyAttach>m.canopyLower&&m.canopyAttach<style.h+extra);
 assert(m.signY+m.signHalfHeight<style.h+extra);
}
assert(A.streetScale.streetSignY-A.streetScale.streetSignHalfHeight>.245);
