#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const R=new Function(fs.readFileSync(path.join(__dirname,'../game/js/pedrig.js'),'utf8')+'\nreturn SofiaPedRig;')();
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(let i=0;i<240;i++)for(const g of [0,.25,.5,.75,1])for(const side of [-1,1]){
  const phase=i*Math.PI/120;
  const l=R.leg(phase,g,side);
  near(dist(l.root,l.joint),R.lengths.thigh);near(dist(l.joint,l.end),R.lengths.shin);
  assert(l.end[1]>=.046-1e-8);
  if(g===0||Math.sin(phase+(side>0?0:Math.PI))<=0)near(l.lift,0);
  for(const action of ['walk','photo','umbrella']){
    const a=R.arm(phase,g,side,action);
    near(dist(a.root,a.joint),R.lengths.upperArm);near(dist(a.joint,a.end),R.lengths.forearm);
    if(action==='photo')assert(a.end[1]>a.root[1]);
  }
}
for(const side of [-1,1])near(dist(R.leg(0,1,side).end,R.leg(Math.PI*2,1,side).end),0);
assert.deepEqual(R.frames(0),{a:0,b:1,t:0});
assert.equal(R.frames(-.01).b,0);
assert.equal(R.detail(4,'near'),'near');assert.equal(R.detail(4,'mid'),'mid');
assert.equal(R.detail(11,'far'),'far');assert.equal(R.detail(11,'mid'),'mid');
assert.equal(R.gait(-1),0);assert.equal(R.gait(2),1);
console.log('Pedestrian rig contracts passed: continuous cycle, limb lengths, action grips and LOD hysteresis');

const crowd=Array.from({length:60},(_,i)=>({distance:3-i*.04,lod:i%5?'near':'mid'}));
const selected=R.selectImports(crowd);
assert.equal(selected.size,R.importBudget.actors);
assert(selected.has(crowd[59]));assert(!selected.has(crowd[0]));
assert([...selected].every(q=>q.lod==='near'));
