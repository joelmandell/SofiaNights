'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../game/js/render3d.js','utf8');
const read=name=>{
  const begin=source.indexOf('  function '+name+'(');
  assert(begin>=0,name+' missing');
  return source.slice(begin,source.indexOf('\n  }',begin)+4);
};
const lighting=new Function('game','clamp',`
  const sun={};
  ${source.match(/const mix = .*;/)[0]}
  ${read('sky')}
  return {...sky(),light:sun.dir,color:sun.col};
`);
const sample=(hour,night,season=1.5,atmosphere={})=>lighting({
  t:1200*season,dayTime:()=>hour/24,nightFactor:()=>night,environment:{atmosphere}
},(x,a,b)=>Math.max(a,Math.min(x,b)));
for(const weather of [{},{snowfall:1},{storm:1},{fog:.5,rain:.5}]){
  for(let i=0;i<96;i++){
    const h=i/4,f=sample(h,Math.min(1,Math.max(0,Math.abs(h-12)-5)),i/24,weather);
    for(const v of [f.light,f.celestial])assert(Math.abs(Math.hypot(...v)-1)<1e-10);
    assert(f.light[1]>0);
    for(const x of [...f.top,...f.low,...f.color,f.disc,f.haze])assert(x>=0&&x<=1);
  }
}
const midnight=sample(0,1),end=sample(24,1);
for(const key of ['celestial','light','color','top','low']){
  midnight[key].forEach((v,i)=>assert(Math.abs(end[key][i]-v)<1e-10,key+' jumps at midnight'));
}
assert(midnight.celestial[1]<0&&midnight.disc===0);
assert(sample(6,.5).celestial[0]>.95&&sample(18,.5).celestial[0]<-.95);
assert(sample(12,0,1.5).celestial[1]>sample(12,0,3.5).celestial[1]);
assert(sample(12,0,1.5,{storm:1}).disc<.1);
assert.equal(sample(12,0,1.5,{fog:1}).haze,1);
const wrap=new Function(read('wrappedRainAxis')+';return wrappedRainAxis')();
for(const range of [3.5,10])for(const x of [-187.2,0,48.1,172.5])for(let i=0;i<101;i++){
  const y=wrap(i*.1,x,range),shift=wrap(i*.1,x+.01,range);
  assert(Math.abs(y-x)<=range+1e-10);
  if(Math.abs(y-x)<range-.02)assert.equal(shift,y,'rain follows the camera');
  else assert(Math.abs(y-shift)<1e-10||Math.abs(shift-y-2*range)<1e-10);
}
console.log('Daylight, seasonal sun, cloud attenuation and world-space rain passed.');
