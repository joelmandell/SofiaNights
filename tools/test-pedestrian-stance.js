#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const js=path.join(__dirname,'../game/js');
const {G,A,WorldScale}=new Function(
  fs.readFileSync(path.join(js,'gltf.js'),'utf8')+'\n'+
  fs.readFileSync(path.join(js,'actorassets.js'),'utf8')+'\n'+
  fs.readFileSync(path.join(js,'util.js'),'utf8')+'\n'+
  'return {G:SofiaGltf,A:SofiaActorAssets,WorldScale};'
)();
const manifest=new Function(fs.readFileSync(path.join(js,'imported-assets.js'),'utf8')+
  '\nreturn SofiaActorManifest;')();
const spans=[];
for(const entry of manifest.pedestrians){
  const bytes=fs.readFileSync(path.join(__dirname,'../game/assets/actors',entry.file));
  const model=A.pedestrian(G.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
  assert(model.skinned,entry.file+' must use the weighted production clip');
  const named=model.skin.joints.map((node,j)=>({j,name:model.skin.nodes[node].name}));
  const feet={
    L:named.filter(q=>/^(foot|toe)/i.test(q.name)&&q.name.endsWith('.L')).map(q=>q.j),
    R:named.filter(q=>/^(foot|toe)/i.test(q.name)&&q.name.endsWith('.R')).map(q=>q.j),
  };
  const z={L:[],R:[]};
  for(let frame=0;frame<12;frame++){
    const palette=A.skinPalette(model,{a:frame,b:(frame+1)%12,t:0},1);
    const pose=A.skinWithPalette(model,palette);
    for(const side of ['L','R']){
      let total=0,count=0;
      for(let i=0;i<model.count;i++){
        let footWeight=0;
        for(let j=0;j<4;j++)if(feet[side].includes(model.joints.data[i*4+j]))footWeight+=model.weights.data[i*4+j];
        if(footWeight<.3)continue;
        total+=pose[i*10+2];count++;
      }
      assert(count>100,entry.file+' has no measurable '+side+' foot vertices');
      z[side].push(total/count);
    }
  }
  const ranges=['L','R'].map(side=>Math.max(...z[side])-Math.min(...z[side]));
  assert(ranges.every(Number.isFinite),entry.file+' has invalid stance trajectory');
  spans.push({file:entry.file,ranges,short:WorldScale.shortStride(entry.id)});
}
assert.equal(spans.length,36,'stance review must include every shipped pedestrian');
for(const short of [false,true]){
const group=spans.filter(row=>row.short===short);
assert.equal(group.length,short?6:30);
const all=group.flatMap(row=>row.ranges),mean=all.reduce((s,v)=>s+v,0)/all.length;
assert(Math.abs(mean-(short?.37175:.5336))<.002,`shipped foot-contact spans changed: ${mean}`);
const cycle=short?WorldScale.coatGaitCycleModelUnits:WorldScale.pedestrianGaitCycleModelUnits;
const distance=cycle*WorldScale.pedestrianMeshScale*.96;
assert(Math.abs(WorldScale.pedestrianWalkPhase(distance,1,short)-2*Math.PI)<1e-9);
assert(Math.abs(cycle-2*mean)<.002,`root cadence does not match the measured two-foot cycle: ${cycle} vs ${2*mean}`);
const maxSlipTiles=Math.max(...all.map(span=>Math.abs(cycle/2-span)*WorldScale.pedestrianMeshScale*.96*1.08));
assert(maxSlipTiles<=.01,`worst stance drift exceeds 0.01 tile: ${maxSlipTiles}`);
console.log(JSON.stringify({short,profiles:group.length,feet:all.length,meanFootTravelPerPlantedHalfCycle:mean,
  configuredRootTravelPerCycle:cycle,maxHeightFactor:1.08,maxStanceDriftTiles:maxSlipTiles,
  criterionTiles:.01}));
}
