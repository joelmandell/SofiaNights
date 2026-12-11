'use strict';
const assert = require('node:assert/strict');
const h = require('./traffic-fixture-harness');
const fixture = `
const advance=(fps,startWeather,targetWeather,duration)=>{
  const g=new Game();g.environment={snow:0,wet:0,revision:0};g.weather=startWeather;
  const count=Math.round(fps*duration),dt=1/fps;
  for(let i=0;i<count;i++)g.tick(dt);
  const before={...g.environment};g.weather=targetWeather;
  for(let i=0;i<count;i++)g.tick(dt);
  return {before,after:{...g.environment}};
};
const fps=[30,60,120];
const onset=fps.map(f=>advance(f,'clear','rain',1));
const clearing=fps.map(f=>advance(f,'rain','clear',1));
const g=new Game();g.environment={snow:.63,wet:.42,revision:17};g.weather='rain';g.save();
const loaded=new Game();const loadedOk=loaded.load();
const view=Object.create(Renderer.prototype);view.g=loaded;const rendered={snow:view.snow,wet:view.wet};
const old=JSON.parse(localStorage.getItem(SAVE_KEY));delete old.environment;localStorage.setItem(SAVE_KEY,JSON.stringify(old));
const legacy=new Game();const legacyOk=legacy.load();
return {onset,clearing,loadedOk,restored:loaded.environment,rendered,legacyOk,legacy:legacy.environment};
`;
const r = new Function(h.prefix + h.code + fixture)();
for (const set of [r.onset, r.clearing]) for (const phase of ['before', 'after'])
  for (const key of ['snow', 'wet'])
    assert(set.every(q => Math.abs(q[phase][key] - set[1][phase][key]) < 1e-10), `surface state differs by FPS: ${phase}.${key}`);
assert(r.onset.every(q => q.before.wet === 0 && q.after.wet > .97));
assert(r.clearing.every(q => q.before.wet > .97 && q.after.wet < .03));
assert(r.loadedOk && r.restored.snow === .63 && r.restored.wet === .42 && r.restored.revision === 17, 'save/reload lost accumulated environment state');
assert(r.rendered.snow === .63 && r.rendered.wet === .42, 'renderer did not read the restored game environment');
assert(r.legacyOk && r.legacy.snow === 0 && r.legacy.wet === 0 && r.legacy.revision === 0, 'legacy save did not load with bounded environment defaults');
console.log('Game-owned surface transitions and save/reload passed:', {onset:r.onset[1],clearing:r.clearing[1],restored:r.restored,rendered:r.rendered,legacy:r.legacy});
