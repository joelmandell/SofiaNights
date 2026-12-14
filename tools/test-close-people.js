'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game=path.join(__dirname,'../game');
const code=['gltf','imported-assets','close-people','actorassets'].map(n=>fs.readFileSync(path.join(game,'js',n+'.js'),'utf8')).join('\n');
const {G,A,base,detail}=new Function(code+';return {G:SofiaGltf,A:SofiaActorAssets,base:SofiaActorManifest,detail:SofiaClosePeople}')();
const scale=new Function(fs.readFileSync(path.join(game,'js/util.js'),'utf8')+';return WorldScale;')();
assert.equal(A.closeRegistry.stats().budget,18*1024*1024);
assert.deepEqual(detail.pedestrians.map(p=>[p.id,p.season]),base.pedestrians.map(p=>[p.id,p.season]));
for(const p of detail.pedestrians){
 const bytes=fs.readFileSync(path.join(game,'assets/actors',p.file));
 const raw=G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 assert(raw.idx&&raw.tris>13000&&raw.tris<=16500,p.id);
 const m=A.pedestrian(raw);
 // Exercise the runtime retargeting on every production skeleton.
 const point=(p,j,v)=>[0,1,2].map(row=>{
  const k=j*12+row*4;
  return p[k]*v[0]+p[k+1]*v[1]+p[k+2]*v[2]+p[k+3];
 });
 const span=(scale.shortStride(p.id)?scale.coatGaitCycleModelUnits:scale.pedestrianGaitCycleModelUnits)/2;
 const frames=Array.from({length:24},(_,i)=>{
  const phase=i*Math.PI/12,a=i>>1;
  const base=A.skinPalette(m,{a,b:(a+1)%12,t:i%2*.5},1);
  const pose=A.lifePose(m,base,1,1,false,phase,.35,span);
  assert(pose.every(Number.isFinite));
  return pose;
 });
 for(const [i,side] of ['L','R'].entries()){
  const {wrist,origins}=m.arms[side],foot=m.arms.legs[i].foot;
  const wrists=frames.map(q=>point(q,wrist,origins[2]));
  const feet=frames.map(q=>point(q,foot.id,foot.origin));
  const contact=i?18:6,back=i?6:18;
  assert(wrists[back][2]-wrists[contact][2]>.12,p.id+' arm swing');
  assert(feet[contact][2]-feet[back][2]>span-.06,p.id+' foot travel');
  assert(feet[i?12:0][1]>feet[i?0:12][1]+.025,p.id+' toe lift');
  for(let n=0;n<24;n++){
   const prev=wrists[(n+23)%24];
   assert(Math.hypot(...wrists[n].map((v,k)=>v-prev[k]))<.075,p.id+' wrist snap');
  }
 }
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
