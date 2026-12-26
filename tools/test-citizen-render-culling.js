#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../game/js/render3d.js'),'utf8');
const loops=[...source.matchAll(/for\s*\(const\s+p\s+of\s+renderer\.peds\)\s*\{/g)];
assert.equal(loops.length,4,'expected the four WebGL pedestrian paths: atlas, shadow, meshes/skinning and instancing');
for(const [i,m] of loops.entries()){
  const body=source.slice(m.index,source.indexOf('\n      }',m.index)+8);
  assert(/p\.state\s*===\s*'dormant'/.test(body),`WebGL pedestrian path ${i+1} can render dormant residents`);
}
console.log('Dormant resident WebGL exclusion contracts passed across atlas, shadow, mesh/skinning and instancing paths');
