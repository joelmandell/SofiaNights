'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['util','streets','car-dimensions','street-cars'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const {S,G}=new Function(code+';return {S:StreetCars,G:VehicleGeometry}')();
assert.equal(S.cars.length,277);
assert.equal(new Set(S.cars.map(c=>c.make)).size,40);
const manifest=fs.readFileSync(__dirname+'/cars/street-models.txt','utf8').trim().split(/\r?\n/).flatMap(line=>{
 const [make,list]=line.split('|');
 return list.split(',').map(model=>make+'|'+model);
});
assert.deepEqual(S.cars.map(c=>c.make+'|'+c.name+':'+c.style),manifest);
assert.equal(new Set(manifest).size,277);
const reached=new Set(),shapes=new Set();
const {createHash}=require('node:crypto');
for(const kind of ['sedan','hatch']){
 for(let i=0;i<10000;i++){
  const c=S.choose(kind,'car:'+i);
  if(reached.has(c))continue;
  reached.add(c);
  const m=S.geometry(c,kind),d=G.size(kind);
  assert(m.axles[0]<0&&m.axles[1]>0);
  assert(Math.max(-m.axles[0],m.axles[1])+m.r<=d.l,c.name);
  const lamps=new Set();
  const positions=new Float32Array(m.body.length/10*3);
  for(let j=0,k=0;j<m.body.length;j+=10){
   lamps.add(m.body[j+9]);
   for(let p=0;p<3;p++)positions[k++]=m.body[j+p];
  }
  assert.deepEqual([...lamps].sort(),[0,1,2,3,4],c.name+' missing an active lamp group');
  const hash=createHash('sha256').update(positions).digest('hex');
  assert(!shapes.has(hash),c.name+' duplicates an existing mesh');
  shapes.add(hash);
  for(const a of [m.body,m.tyres]){
   assert(a.length>0&&a.length%30===0&&a.every(Number.isFinite));
   for(let j=0;j<a.length;j+=10){
    assert(Math.abs(a[j])<d.l&&Math.abs(a[j+2])<d.w,c.name);
    assert(Math.hypot(a[j+3],a[j+4],a[j+5])>.98,c.name);
   }
  }
  assert.equal(S.choose(kind,'car:'+i),c);
 }
}
assert.equal(reached.size,277);
console.log('All 277 vehicle dimension profiles reachable and bounded');
