'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['util','streets','car-dimensions','street-cars'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const {S,G}=new Function(code+';return {S:StreetCars,G:VehicleGeometry}')();
assert.equal(S.cars.length,152);
assert.equal(new Set(S.cars.map(c=>c.make)).size,25);
const reached=new Set();
for(const kind of ['sedan','hatch']){
 for(let i=0;i<10000;i++){
  const c=S.choose(kind,'car:'+i);
  if(reached.has(c))continue;
  reached.add(c);
  const m=S.geometry(c,kind),d=G.size(kind);
  assert(m.axles[0]<0&&m.axles[1]>0);
  assert(Math.max(-m.axles[0],m.axles[1])+m.r<=d.l,c.name);
  for(const a of [m.body,m.tyres]){
   assert(a.length>0&&a.length%30===0&&a.every(Number.isFinite));
   for(let j=0;j<a.length;j+=10){
    assert(Math.abs(a[j])<d.l*1.04&&Math.abs(a[j+2])<d.w*1.1,c.name);
    assert(Math.hypot(a[j+3],a[j+4],a[j+5])>.98,c.name);
   }
  }
  assert.equal(S.choose(kind,'car:'+i),c);
 }
}
assert.equal(reached.size,152);
console.log('All 152 vehicle dimension profiles reachable and bounded');
