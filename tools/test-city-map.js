'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const data=Function(fs.readFileSync('game/js/city-data.js','utf8')+';return SofiaCityData')();
const modes=new Set(['0','1','3','11']);
assert.deepEqual(new Set(data.routes.map(p=>p[0])),modes);
for(const [offset,paths] of [[1,data.roads],[2,data.routes]]){
  for(const p of paths){
    assert(p.length>=offset+4&&(p.length-offset)%2===0);
    for(let i=offset;i<p.length;i++)assert(Number.isFinite(p[i]));
  }
}
for(const [x,y,,types] of data.stops){
  assert(Number.isFinite(x)&&Number.isFinite(y)&&types.length&&types.every(t=>modes.has(t)));
}
for(const name of ['Obelya','Obelya 1','Obelya 2']){
  const [x,y]=data.places.find(p=>p[3]===name);
  assert(x<-1200&&y<-1200);
  assert(data.roads.some(p=>Math.hypot(p[1]-x,p[2]-y)<300));
  assert(data.stops.some(p=>Math.hypot(p[0]-x,p[1]-y)<700));
}
console.log('Verified Sofia network geometry and Obelya coverage');
