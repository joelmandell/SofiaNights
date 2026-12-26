'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prefix,code}=require('./traffic-fixture-harness');
const environment=fs.readFileSync(__dirname+'/../game/js/environmentassets.js','utf8');
const {Game,E}=new Function(prefix+code+environment+';return {Game,E:SofiaEnvironment}')();
const plants=new Game().props;
assert(plants.some(p=>p.kind==='pine'),'no normal game site reaches evergreen assets');
const stages=new Set(),leaves=plants.filter(p=>p.kind!=='pine');
for(const p of leaves){
  let first=4800;
  for(let t=4660;t<=4800;t+=20){
    const season=E.siteSeason(p.kind,p.x,p.y,Math.floor(t/1200)%4,t);
    if(season===0)first=Math.min(first,t);
    assert.equal(season,t>=first?0:3);
  }
  stages.add(first);
}
assert(stages.size>1,'every plant changes on the same turn');
for(const t of [0,1150,2400,3580,4800])assert.equal(E.siteSeason('pine',2,3,Math.floor(t/1200)%4,t),1);
const mainBranches=a=>a.shapes.filter(q=>q.shape==='branch'&&q.args[0]===0&&q.args[6]===.023);
const envelope={tree:1.08,chestnut:1.08,pine:1,bush:1.05};
for(const [kind,family] of Object.entries(E.plants))for(const [variant,row] of family.entries()){
  for(const near of [false,true]){
    const seasons=[0,1,2,3].map(phase=>E.vegetation(kind,variant,near,phase));
    for(const [phase,asset] of seasons.entries()){
      assert.equal(asset.id,row[0]);
      assert(Object.isFrozen(asset.shapes));
      assert.equal(asset,E.vegetation(kind,variant+family.length,near,phase+4));
      const m=E.mesh(asset);
      assert(m.triangles<=(near?2500:100),asset.id+' seasonal budget');
      assert(asset.shapes.length<=24);
      const v=m.vertices;
      assert(v.every(Number.isFinite));
      for(let j=0;j<v.length;j+=10){
        assert(Math.abs(Math.hypot(v[j+3],v[j+4],v[j+5])-1)<1e-5,asset.id+' invalid normal');
        assert(Math.hypot(v[j],v[j+2])<=envelope[kind]*row[3]+1e-6,asset.id+' walk radius');
      }
    }
    if(kind==='pine'){
      assert(seasons.every(a=>a===seasons[0]));
      assert.equal(seasons[0].shapes.some(q=>q.bough!=null),near);
    }else if(near&&(kind==='tree'||kind==='chestnut')){
      assert(mainBranches(seasons[0]).length>=4);
      assert.deepEqual(mainBranches(seasons[1]),mainBranches(seasons[3]));
      assert.equal(seasons[0].shapes.some(q=>q.bloom),kind==='chestnut');
      assert(!seasons.slice(1).some(a=>a.shapes.some(q=>q.bloom)));
    }
  }
}
for(const variant of [1,3]){
  assert(E.vegetation('bush',variant,true,3).shapes.some(q=>q.shape==='branch'));
  assert(!E.vegetation('bush',variant,true,3).shapes.some(q=>q.foliage));
}
const breeze={windEast:1,windSouth:0,windMps:9};
for(let i=0;i<200;i++){
  const lean=E.canopySway(7,3,breeze,i/4);
  assert(Math.abs(lean)<.05);
  assert.equal(lean,-E.canopySway(7,3,{...breeze,windEast:-1},i/4));
  assert.equal(E.canopySway(7,3,{...breeze,windMps:0},i/4),0);
}
console.log('Seasonal canopy, stable winter limbs, flowering, wind, cache and walk envelopes passed.');
