'use strict';
const assert = require('node:assert/strict');
const h = require('./traffic-fixture-harness');
const fixture = `
const advance=(fps,startWeather,targetWeather,duration)=>{
  const g=new Game();g.environment={snow:0,wet:0,revision:0};g.weather=startWeather;
  const count=Math.round(fps*duration),dt=1/fps;
  for(let i=0;i<count;i++)g.tick(dt);
  const before={...g.environment,atmosphere:{...g.environment.atmosphere}};g.weather=targetWeather;
  for(let i=0;i<count;i++)g.tick(dt);
  return {before,after:{...g.environment,atmosphere:{...g.environment.atmosphere}}};
};
const fps=[30,60,120];
const onset=fps.map(f=>advance(f,'clear','rain',1));
const clearing=fps.map(f=>advance(f,'rain','clear',1));
const fog=fps.map(f=>advance(f,'clear','fog',2));
const storm=fps.map(f=>advance(f,'clear','storm',2));
const g=new Game();g.environment={snow:.63,wet:.42,revision:17,windMps:6.5,atmosphere:{cloud:.61,rain:.2,snowfall:.3,fog:.4,storm:.5}};g.weather='rain';g.save();
g.environment.temperatureC=6.5;g.save();
const loaded=new Game();const loadedOk=loaded.load();
const malformedSave=JSON.parse(localStorage.getItem(SAVE_KEY));malformedSave.environment.windMps=999;malformedSave.environment.temperatureC=1000;localStorage.setItem(SAVE_KEY,JSON.stringify(malformedSave));
const malformedWind=new Game();malformedWind.load();
const liveWind=new Game(),windNow=Date.now();liveWind.setLiveWeather({kind:'rain',temp:8,feels:7,isDay:true,wind:36,at:windNow});
for(let i=0;i<200;i++)liveWind.advanceEnvironment(.1);
const tempGame=new Game();tempGame.setLiveWeather({kind:'clear',temp:0,feels:0,isDay:true,wind:0,at:windNow});tempGame.advanceEnvironment(.1);
tempGame.setLiveWeather({kind:'clear',temp:20,feels:20,isDay:true,wind:0,at:windNow});for(let i=0;i<10;i++)tempGame.advanceEnvironment(.1);
const meltAt=temp=>{const q=new Game();q.environment.snow=1;q.setLiveWeather({kind:'clear',temp,feels:temp,isDay:true,wind:0,at:windNow});for(let i=0;i<100;i++)q.advanceEnvironment(.1);return q.environment.snow;};
const coldSnow=meltAt(-5),warmSnow=meltAt(24);
const view=Object.create(Renderer.prototype);view.g=loaded;const rendered={snow:view.snow,wet:view.wet};
const old=JSON.parse(localStorage.getItem(SAVE_KEY));delete old.environment;localStorage.setItem(SAVE_KEY,JSON.stringify(old));
const legacy=new Game();const legacyOk=legacy.load();
return {onset,clearing,fog,storm,loadedOk,restored:loaded.environment,rendered,legacyOk,legacy:legacy.environment,liveWind:liveWind.environment.windMps,malformedWind:malformedWind.environment.windMps,malformedTemp:malformedWind.environment.temperatureC,temperatureTransition:tempGame.environment.temperatureC,coldSnow,warmSnow};
`;
const r = new Function(h.prefix + h.code + fixture)();
for (const set of [r.onset, r.clearing]) for (const phase of ['before', 'after'])
for (const key of ['snow', 'wet', 'windMps'])
    assert(set.every(q => Math.abs(q[phase][key] - set[1][phase][key]) < 1e-10), `surface state differs by FPS: ${phase}.${key} ${JSON.stringify(set.map(q=>q[phase][key]))}`);
for (const set of [r.onset,r.clearing,r.fog,r.storm]) for(const phase of ['before','after'])
  for(const key of ['cloud','rain','snowfall','fog','storm'])
    assert(set.every(q=>Math.abs(q[phase].atmosphere[key]-set[1][phase].atmosphere[key])<1e-10),`atmosphere differs by FPS: ${phase}.${key}`);
assert(r.onset.every(q => q.before.wet === 0 && q.after.wet > .97));
assert(r.clearing.every(q => q.before.wet > .97 && q.after.wet < .03));
assert(r.onset.every(q=>q.after.atmosphere.rain>.36&&q.after.atmosphere.cloud>.63),'rain/cloud atmosphere did not transition smoothly toward target');
assert(r.clearing.every(q=>q.after.atmosphere.rain<q.before.atmosphere.rain),'rain atmosphere did not begin clearing');
assert(r.fog.every(q=>q.after.atmosphere.fog>.59&&q.after.atmosphere.cloud<.4),'fog/cloud did not transition smoothly toward target');
assert(r.storm.every(q=>q.after.atmosphere.storm>.73&&q.after.atmosphere.cloud>.73),'storm/cloud did not transition smoothly toward target');
assert(r.loadedOk && r.restored.snow === .63 && r.restored.wet === .42 && r.restored.windMps===6.5 && r.restored.temperatureC===6.5 && r.restored.revision === 17 && r.restored.atmosphere.fog===.4 && r.restored.atmosphere.storm===.5, 'save/reload lost accumulated environment state');
assert(r.rendered.snow === .63 && r.rendered.wet === .42, 'renderer did not read the restored game environment');
assert(r.legacyOk && r.legacy.snow === 0 && r.legacy.wet === 0 && r.legacy.windMps===2 && r.legacy.temperatureC===null && r.legacy.revision === 0 && r.legacy.atmosphere.cloud===.55 && r.legacy.atmosphere.rain===0, 'legacy save did not load with bounded environment defaults');
assert(r.liveWind>8.9&&r.liveWind<=10,'live km/h wind did not convert to and approach its m/s target');
assert(r.malformedWind===2&&r.malformedTemp===null,'out-of-range persisted weather escaped the bounded fallback');
assert(r.temperatureTransition>0&&r.temperatureTransition<20,'live temperature changed without a smooth transition');
assert(r.warmSnow<r.coldSnow&&r.warmSnow<.01&&r.coldSnow>.8,'snow melt did not respond gradually to live temperature');
console.log('Game-owned surface, atmosphere, temperature, wind transitions and save/reload passed:', {onset:r.onset[1],clearing:r.clearing[1],fog:r.fog[1].after.atmosphere,storm:r.storm[1].after.atmosphere,temperatureC:r.temperatureTransition,liveWindMps:r.liveWind,coldSnow:r.coldSnow,warmSnow:r.warmSnow,restored:r.restored,legacy:r.legacy});

const drift = new Function(h.prefix+h.code+`
const sample=(temp,bearing)=>{
  const g=new Game();
  g.environment.snow=1;
  g.setLiveWeather({kind:'clear',temp,feels:temp,isDay:true,wind:36,windFromDeg:bearing,snowDepthM:0,at:Date.now()});
  for(let i=0;i<30;i++)g.advanceEnvironment(.1);
  return g;
};
const warm=sample(4,359),cold=sample(-4,90);
warm.liveWeather.windFromDeg=1;
for(let i=0;i<20;i++)warm.advanceEnvironment(.1);
warm.save();
const restored=new Game();
if(!restored.load())throw Error('failed to restore thaw');
return {warm:warm.environment,cold:cold.environment,restored:restored.environment};
`)();
assert(drift.warm.windSouth>.99&&drift.warm.driftZ>0,'north wrap reversed the wind');
assert(drift.cold.driftX<0&&Math.abs(drift.cold.driftZ)<1e-6,'easterly drifted in the wrong direction');
assert(drift.warm.meltwater>0&&drift.warm.wet>0&&drift.cold.wet===0,'thaw must depend on temperature');
assert.equal(drift.restored.windFromDeg,drift.warm.windFromDeg);
assert.equal(drift.restored.meltwater,drift.warm.meltwater);
