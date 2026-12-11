'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./traffic-fixture-harness');
const render = fs.readFileSync('game/js/render.js', 'utf8');
const render3d = fs.readFileSync('game/js/render3d.js', 'utf8');
const main = fs.readFileSync('game/js/main.js', 'utf8');
const world = fs.readFileSync('game/js/world.js', 'utf8');

assert.match(world, /advanceEnvironment\(dt\)/);
assert.match(world, /environment:\s*\{[\s\S]*snow: this\.environment\.snow,[\s\S]*atmosphere: \{ \.\.\.\(this\.environment\.atmosphere\|\|\{\}\) \}/);
assert.match(world, /this\.environment = \{\s*snow: Number\.isFinite\(savedEnvironment\?\.snow\)/);
assert.match(render, /get snow\(\) \{ return this\.g\?\.environment\?\.snow \|\| 0; \}/);
assert.match(render, /get wet\(\) \{ return this\.g\?\.environment\?\.wet \|\| 0; \}/);
assert.doesNotMatch(render, /this\.wet\s*=|this\.snow\s*=/);
assert.match(render, /const wet = Math\.max\(0, Math\.min\(1, this\.wet \|\| 0\)\)/);
assert.match(render3d, /game && game\.environment && game\.environment\.wet/);
assert.match(render3d, /game && game\.environment && game\.environment\.snow/);
assert.match(render3d, /environment\.atmosphere\?\.cloud/);
assert.match(render3d, /atmosphere\.storm/);
assert.match(main, /game\.tick\(dt\);[\s\S]*Trams\.update\(dt\);\s*renderer\.update\(dt\);/);

const fixture = `
const run=(fps,weather,duration)=>{
  const g=new Game(),r=Object.create(Renderer.prototype);r.g=g;g.weather=weather;
  const frames=Math.round(fps*duration),dt=1/fps;let switched=null;
  for(let i=0;i<frames;i++){
    g.tick(dt);
    if(i===Math.floor(frames/2)){switched={snow:r.snow,wet:r.wet};}
  }
  return {snow:g.environment.snow,wet:g.environment.wet,switched};
};
return {rain:[30,60,120].map(fps=>run(fps,'rain',2)),snow:[30,60,120].map(fps=>run(fps,'snow',2))};
`;
const result = new Function(h.prefix + h.code + fixture)();
for (const state of ['rain', 'snow']) {
  const rows = result[state];
  for (const key of ['snow', 'wet'])
    assert(rows.every(q => Math.abs(q[key] - rows[1][key]) < 1e-10), `${state} environment varies by FPS for ${key}`);
  assert(rows.every(q => q.switched.snow <= q.snow + 1e-10 && q.switched.wet <= q.wet + 1e-10), `${state} view read mutated environment`);
}
assert(result.rain.every(q => q.wet > .999 && q.snow === 0));
assert(result.snow.every(q => q.snow > .9 && q.wet === 0));
console.log('Game-owned surface state is frame-rate independent and shared by Canvas/WebGL:', result);
