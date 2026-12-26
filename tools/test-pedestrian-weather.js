// Wardrobe, mobile fallback and weather interpolation on the production calendar.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=['util','world','render','imported-assets','close-people','actorassets']
  .map(name=>fs.readFileSync(path.join(__dirname,'../game/js',name+'.js'),'utf8')).join('\n');
const {A,Game,Renderer}=new Function(source+'\nreturn {A:SofiaActorAssets,Game,Renderer};')();

const walker=Object.freeze({seed:.1,ph:1,sh:'#4a6a8a',sk:'#e8b48f',tr:'#3a3448',hr:'#2a2028'});
const second=Object.freeze({seed:.42});
function climate(t) {
  const g=Object.create(Game.prototype);
  g.weather='clear';g.t=t;g.liveWeather=null;g.advanceEnvironment(.1);
  return g;
}
const july=climate(1680),january=climate(3740);
const hot=A.appearance(walker,july);
assert(hot.hot&&!hot.coat);
assert.equal(A.appearance(walker,july),hot,'same weather should reuse the wardrobe');
const cold=A.appearance(walker,january);
assert(cold.coat&&cold.scarf&&cold.season==='winter');
assert.equal(A.appearance(walker,{snow:1}).hat,'beanie');
assert.equal(A.appearance(walker,{liveWeather:{temp:-5},liveFresh:()=>false}).season,'summer');
assert.equal(A.appearance(walker,{liveWeather:{temp:-5},liveFresh:()=>true}).season,'winter');
assert.equal(A.appearance(Object.freeze({ph:4,seed:NaN}),july).seed,0);
assert.equal(A.appearance(Object.freeze({ph:2}),july).seed,0);
const saved=JSON.stringify(july.environment);
const view={...july,environment:JSON.parse(saved),liveWeather:{temp:-9},liveFresh:()=>true};
assert.equal(A.appearance(walker,view).season,'summer','raw live sample bypassed shared temperature');
view.environment.temperatureC=12;
assert(A.appearance(walker,view).coat&&!A.appearance({seed:.88},view).coat);
view.environment.temperatureC=21;view.environment.snow=.95;
assert(!A.appearance(walker,view).coat,'residual snow cover alone changed wardrobe');
view.environment.atmosphere.snowfall=.95;
assert(A.appearance(walker,view).coat,'heavy snow failed to affect clothing');
assert.equal(JSON.stringify(july.environment),saved);

for(const weather of ['rain','storm']){
  const g=climate(1680);
  g.weather=weather;
  assert(!A.appearance(walker,g).umbrella,'raw weather flag ignored the smoothed atmosphere');
  for(let i=0;i<6;i++)g.advanceEnvironment(.1);
  assert(A.appearance(walker,g).umbrella&&!A.appearance(second,g).umbrella,'rain onset should stagger umbrellas');
  for(let i=0;i<50;i++)g.advanceEnvironment(.1);
  assert(A.appearance(second,g).umbrella);
  g.weather='clear';g.advanceEnvironment(.1);
  assert(A.appearance(second,g).umbrella,'last visible rain should keep umbrellas up');
  for(let i=0;i<90;i++)g.advanceEnvironment(.1);
  g.environment.wet=1;
  assert(!A.appearance(walker,g).umbrella,'wet ground is not precipitation');
}

// Canvas fallback presents the same colors, with the camera taking priority.
const paint=(p,g)=>{
  const colors=[],rotation=[];
  const ctx=new Proxy({rotate:v=>rotation.push(v),fill(){colors.push(this.fillStyle);}},{
    get(target,key){return target[key]||(()=>({addColorStop(){}}));}
  });
  Renderer.prototype.drawPed.call({ctx,z:.7,g,worldToScreen:()=>({x:100,y:50})},p);
  return {colors,rotation};
};
const rain=climate(1680);
rain.environment.atmosphere.rain=.95;
const umbrella=paint(walker,rain);
assert(umbrella.colors.includes(A.appearance(walker,rain).canopy));
assert(umbrella.rotation.length===1&&Number.isFinite(umbrella.rotation[0])&&umbrella.rotation[0]!==0);
assert.equal(paint({...walker,photo:1},rain).rotation.length,0);
const frost=climate(3570);
assert(paint(walker,frost).colors.includes(A.appearance(walker,frost).wool));

// A change of season cannot change the actor's catalogue sex or remove
// any outfit from the pool. Both registry detail tiers must agree.
const catalogue=require('./peds/catalogue.json').pedestrians;
const profiles=new Map(catalogue.map(p=>[p.id,p]));
const seen=new Set();
for(let i=0;i<24;i++){
  const seed=(i+.5)/997;
  const [summer,winter]=['summer','winter'].map(season=>{
    const id=A.registry.pedestrianEntry(seed,season).id;
    assert.equal(A.closeRegistry.pedestrianEntry(seed,season).id,id);
    seen.add(id);
    return profiles.get(id);
  });
  assert.equal(summer.sex,winter.sex,summer.id+' -> '+winter.id);
}
assert.equal(seen.size,catalogue.length);
console.log('Pedestrian wardrobe, staggered rain, Canvas accessories and seasonal model pairs passed.');
