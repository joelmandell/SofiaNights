'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('game/js/render.js', 'utf8');
const match = source.match(/function weatherSurfaceStep\(value, target, dt\)\s*\{([^}]+)\}/);
assert(match, 'shared renderer must define elapsed-time wetness transition');
const step = new Function('value', 'target', 'dt', match[1]);
assert.match(source, /this\.wet = weatherSurfaceStep\(this\.wet, wetTarget, dt\)/);

function advance(fps, start=0, target=1, duration=1) {
  let value=start;
  const dt=1/fps, count=Math.round(duration*fps);
  for(let i=0;i<count;i++) value=step(value,target,dt);
  return value;
}
const onsets=[30,60,120].map(fps=>advance(fps));
assert(onsets.every(v=>Math.abs(v-onsets[1])<1e-12), `onset differs by FPS: ${onsets}`);
assert(Math.abs(onsets[1]-.975)<.001, `60 Hz response changed: ${onsets[1]}`);
const clears=[30,60,120].map(fps=>advance(fps,1,0));
assert(clears.every(v=>Math.abs(v-clears[1])<1e-12), `drying differs by FPS: ${clears}`);
assert(Math.abs(clears[1]-.025)<.001, `drying response changed: ${clears[1]}`);
assert.equal(step(.4,.8,10),step(.4,.8,.1), 'visual delta must stay capped at .1s');
assert.equal(step(.4,.8,-1),.4);
assert.equal(step(.4,.8,Infinity),.4);
console.log('Shared wet-surface transition is elapsed-time stable at 30/60/120 Hz:', {onsets,clears});
