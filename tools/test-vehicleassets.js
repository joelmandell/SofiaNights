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
assert.equal(ids.size,40);
assert.equal(V.profiles.bus.length,5);assert.equal(V.profiles.trolleybus.length,3);assert.equal(V.profiles.tram.length,6);
assert.equal(V.transitProfile('bus','route-1-run-3'),V.transitProfile('bus','route-1-run-3'));
assert(V.profiles.tram.includes(V.transitProfile('tram','')));
for(const type of Object.keys(H.families))for(let v=0;v<6;v++)for(const detail of [true,false]){
 const source=H.mesh(type,v,2,detail),b=encode(source);
 const m=G.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 assert.equal(m.tris,source.triangles);assert.equal(m.count,source.vertices.length/10);
 for(let i=0;i<m.count;i++)for(let k=0;k<3;k++)assert.equal(m.pos.data[i*3+k],source.vertices[i*10+k]);
}
assert.equal(V.busStyle({source:'live',kind:'bus'}).id,'green-city');
// A crowded mixed fleet must never exhaust the detailed geometry budget.
const fleet=Array.from({length:200},(_,i)=>({kind:['sedan','bus','trolleybus','tram'][i%4],distance:i*.12}));
const selected=V.selectImports(fleet,4.5,false);
assert.equal(selected.size,V.importBudget.actors);
assert(selected.has(fleet[0]));assert(!selected.has(fleet[199]));
assert(V.importBudget.actors*V.importBudget.perActor<=V.importBudget.triangles);
assert.equal(V.selectImports(fleet,28,false).size,0);
assert.equal(V.selectImports(fleet,28,true).size,8);
const outside=[{kind:'sedan',distance:5.1},{kind:'tram',distance:8.1},{kind:'bus',distance:NaN},{kind:'sedan',distance:-1}];
assert.equal(V.selectImports(outside,4,false).size,0);
const transit={kind:'tram',distance:7};
assert(V.selectImports([transit],4,false).has(transit));
const reversed=fleet.slice().reverse();
assert.deepEqual([...V.selectImports(reversed,4.5,false)], [...selected]);

// The two furthest coaches trade places on either side of the budget
// cutoff. Snapshot objects are fresh every frame, but actor IDs persist.
for(const kind of ['tram','bus','trolleybus']){
 const previous=new Set();
 const zoomFrame=zoom=>{
  const coach={kind,actor:{id:kind+'-zoom'},distance:3};
  const chosen=V.selectImports([coach],zoom,false,previous);
  previous.clear();
  if(chosen.has(coach))previous.add(coach.actor.id);
  return chosen.has(coach);
 };
 assert(!zoomFrame(24.1));
 assert(zoomFrame(24));
 for(let i=0;i<30;i++)assert(zoomFrame(i%2?23.95:24.05),kind+' model toggled during pinch');
 assert(!zoomFrame(25.1));
 assert(!zoomFrame(24.1));
 assert(!zoomFrame(NaN));
 function frame(distance,other=4){
  const rows=Array.from({length:9},(_,i)=>({kind,actor:{id:kind+i},distance:i<7?i*.4:i===7?distance:other}));
  const chosen=V.selectImports(rows,6,false,previous);
  previous.clear();
  for(const q of chosen)previous.add(q.actor.id);
  assert.equal(chosen.size,distance===9?7:8);
  return chosen.has(rows[7]);
 }
 assert(frame(3.99));
 for(let i=0;i<30;i++)assert(frame(i%2?3.98:4.02),kind+' model toggled at budget cutoff');
 assert(!frame(5),'closer challenger could not replace '+kind);
 previous.clear();
 assert(frame(7.99,10));
 assert(frame(8.02,10),kind+' model toggled at range cutoff');
 assert(!frame(9,10),kind+' model remained outside detail range');
}

// Inspect the actual 3D indicator geometry: a right turn illuminates only
// the positive lateral side, a left turn only the negative side.
const renderer=fs.readFileSync(path.join(root,'render3d.js'),'utf8');
const signalBody=renderer.slice(renderer.indexOf('  function vehicleSignals('),renderer.indexOf('\n  const DECAL',renderer.indexOf('  function vehicleSignals(')));
const lamps=new Function(`let boxes=[]; const rgb=x=>x; const carBox=(F,u0,u1,v0,v1,y0,y1,color,em)=>boxes.push({v0,v1,color}); ${signalBody} return turn=>{boxes=[];vehicleSignals({},1,1,1,{turn,blink:1},false);return boxes;};`)();
const right=lamps(1),left=lamps(-1);
assert.equal(right.length,3);assert.equal(left.length,3);
assert(right.every(q=>q.v0>0&&q.v1>0),'right indicator illuminates the wrong side');
assert(left.every(q=>q.v0<0&&q.v1<0),'left indicator illuminates the wrong side');
assert.equal(lamps(0).length,0,'straight movement illuminates an indicator');
console.log('Vehicle profile and residential GLB export contracts passed: 26 road vehicle profiles + 14 transit profiles, 72 round trips');
