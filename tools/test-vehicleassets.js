#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../game/js');
const V=new Function(fs.readFileSync(path.join(root,'vehicleassets.js'),'utf8')+'\nreturn SofiaVehicles;')();
const G=new Function(fs.readFileSync(path.join(root,'gltf.js'),'utf8')+'\nreturn SofiaGltf;')();
const {H,encode}=require('./export-homes.js');
const ids=new Set();
for(const [kind,profiles] of Object.entries(V.profiles))for(let i=0;i<profiles.length;i++){
 const p=V.variant(kind,i);assert(!ids.has(p.id));ids.add(p.id);
 assert.equal(p,V.variant(kind,i+profiles.length));
 assert(p.cabin>0&&p.cabin+Math.abs(p.centre)<=1.00001);
 assert(p.taper>0&&p.taper<=1&&p.roofWidth>0&&p.roofWidth<=(['bus','trolleybus','tram'].includes(kind)?1:.85)&&p.height>=.9&&p.height<=1.12);
}
assert.equal(ids.size,29);
assert.equal(['bus','trolleybus','tram'].filter(k=>V.profiles[k].length===1).length,3);
for(const type of Object.keys(H.families))for(let v=0;v<6;v++)for(const detail of [true,false]){
 const source=H.mesh(type,v,2,detail),b=encode(source);
 const m=G.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 assert.equal(m.tris,source.triangles);assert.equal(m.count,source.vertices.length/10);
 for(let i=0;i<m.count;i++)for(let k=0;k<3;k++)assert.equal(m.pos.data[i*3+k],source.vertices[i*10+k]);
}
assert.equal(V.busStyle({source:'live',kind:'bus'}).id,'green-city');
console.log('Vehicle profile and residential GLB export contracts passed: 26 road vehicle profiles + 3 transit profiles, 72 round trips');
