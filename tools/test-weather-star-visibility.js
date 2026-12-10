'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const canvas = fs.readFileSync(path.join(root, 'game/js/render.js'), 'utf8');
const webgl = fs.readFileSync(path.join(root, 'game/js/render3d.js'), 'utf8');
const match = canvas.match(/function weatherStarVisibility\(kind\)\s*\{([^}]+)\}/);
assert(match, 'shared weather star visibility function is required');
const visible = new Function('kind', match[1]);
assert.match(canvas, /weatherStarVisibility\(this\.g\.weather\)/, 'Canvas must use current weather kind');
assert.match(webgl, /uniform1f\(skyLoc\.stars,\s*kind\s*===\s*'rain'\s*\|\|\s*kind\s*===\s*'storm'\s*\?\s*0\s*:\s*1\)/, 'WebGL precipitation concealment is the reference behavior');
for (const [kind, expected] of [['clear', 1], ['cloud', 1], ['fog', 1], ['snow', 1], ['rain', 0], ['storm', 0], [null, 1], ['unknown', 1]]) {
  assert.equal(visible(kind), expected, `visibility for kind=${kind}`);
}
console.log('Canvas and WebGL hide stars consistently during rain and storms.');
