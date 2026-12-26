'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const canvas = fs.readFileSync(path.join(root, 'game/js/render.js'), 'utf8');
const webgl = fs.readFileSync(path.join(root, 'game/js/render3d.js'), 'utf8');
const match = canvas.match(/function weatherStarVisibility\(kind,atmosphere=null\)\s*\{([^}]+)\}/);
assert(match, 'shared weather star visibility function is required');
const visible = new Function('kind','atmosphere', match[1]);
assert.match(canvas, /weatherStarVisibility\(this\.g\.weather,this\.g\.environment\?\.atmosphere\)/, 'Canvas must read the game-owned atmosphere');
assert.match(webgl, /skyLoc\.stars,1-Math\.max\(0,Math\.min\(1,Math\.max\(rain,storm\)\)\)/, 'WebGL must fade stars with precipitation intensity');
for (const [kind, expected] of [['clear', 1], ['cloud', 1], ['fog', 1], ['snow', 1], ['rain', 0], ['storm', 0], [null, 1], ['unknown', 1]]) {
  assert.equal(visible(kind), expected, `visibility for kind=${kind}`);
}
assert.equal(visible('clear',{rain:.2,storm:0}),.8,'Canvas did not smoothly dim stars in rain onset');
assert.equal(visible('clear',{rain:0,storm:.5}),.5,'Canvas did not smoothly dim stars during storm transition');
console.log('Canvas and WebGL fade stars consistently with shared rain/storm intensity.');
