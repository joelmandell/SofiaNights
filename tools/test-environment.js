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
   assert(['sphere','cylinder','cone','box'].includes(s.shape));
   assert(s.args.every(x=>typeof x==='number'?Number.isFinite(x):/^#[0-9a-f]{6}$/i.test(x)));
   if(s.shape==='box')assert(s.args[0]<s.args[2]&&s.args[1]<s.args[3]&&s.args[4]<s.args[5]);
  }
 }
}
assert.equal(ids.size,60);assert.equal(E.vegetation('constructor',0),null);
console.log('Environment contracts passed: 18 vegetation and 42 furniture recipes');
