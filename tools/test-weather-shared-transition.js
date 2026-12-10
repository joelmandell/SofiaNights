'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const render = fs.readFileSync('game/js/render.js', 'utf8');
const render3d = fs.readFileSync('game/js/render3d.js', 'utf8');
const main = fs.readFileSync('game/js/main.js', 'utf8');

assert.match(render, /this\.wet = 0/);
assert.match(render, /const wetTarget = this\.g\.weather === 'rain' \|\| this\.g\.weather === 'storm' \? 1 : 0/);
assert.match(render, /this\.wet = weatherSurfaceStep\(this\.wet, wetTarget, dt\)/);
assert.match(render, /const wet = Math\.max\(0, Math\.min\(1, this\.wet \|\| 0\)\)/);
assert.match(render, /if \(wet < \.002\) return/);
assert.match(render3d, /const wetAmt = Math\.max\(0, Math\.min\(1, \(renderer && renderer\.wet\) \|\| 0\)\)/);
assert.doesNotMatch(render3d, /let wetAmt = 0|wetAmt \+=|weatherTransitionAlpha/);
assert.match(render3d, /gl\.uniform1f\(l\.wet, wetAmt\)/);
assert.match(main, /Trams\.update\(dt\);\s*renderer\.update\(dt\);/);

const match = render.match(/function weatherSurfaceStep\(value, target, dt\)\s*\{([^}]+)\}/);
assert(match, 'shared renderer must own wetness progression');
const step = new Function('value', 'target', 'dt', match[1]);
function timeline(fps) {
  let wet=0; const dt=1/fps;
  const update=(weather,frames)=>{
    const target=weather==='rain'||weather==='storm'?1:0;
    for(let i=0;i<frames;i++) wet=step(wet,target,dt);
  };
  update('rain',fps);                 // one second of rain while Canvas is active
  const toWebGL=wet;                   // camera switch reads, but does not mutate
  assert.equal(wet,toWebGL);
  update('rain',Math.round(fps*.5));  // same transition continues in WebGL
  const rain=wet;
  update('clear',Math.round(fps*.5)); // begin drying in WebGL
  const toCanvas=wet;
  assert.equal(wet,toCanvas);
  update('clear',Math.round(fps*.5)); // drying continues in Canvas
  return {toWebGL,rain,toCanvas,clear:wet};
}
const runs=[30,60,120].map(timeline);
for(const key of Object.keys(runs[0]))assert(runs.every(r=>Math.abs(r[key]-runs[1][key])<1e-12),`view sequence varies by FPS at ${key}`);
assert(runs[0].toWebGL>.97,'rain accumulated in Canvas before WebGL entry');
assert(runs[0].rain>.99,'rain transition did not continue in WebGL');
assert(runs[0].toCanvas>.15&&runs[0].toCanvas<.2,'drying did not continue through view switch');
assert(runs[0].clear<.03,'drying did not finish in Canvas');
console.log('Shared weather state stays continuous across Canvas/WebGL switches at 30/60/120 Hz:',runs);
