#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../game/js/util.js'),'utf8');
const WorldScale=new Function(source+'\nreturn WorldScale;')();
const base=WorldScale.pedestrianGaitCycleTiles();
assert(Math.abs(base-.197568)<1e-9,`unexpected model-calibrated base stride: ${base}`);
for(const h of [.94,1,1.08]){
  const stride=WorldScale.pedestrianGaitCycleTiles(h);
  const phase=WorldScale.pedestrianWalkPhase(stride,h);
  assert(Math.abs(phase-Math.PI*2)<1e-10,`one gait stride did not complete one animation cycle at height ${h}`);
  assert(Math.abs(stride/base-h)<1e-10,`gait distance did not follow actor height ${h}`);
}
assert.equal(WorldScale.pedestrianWalkPhase(NaN),0);
assert.equal(WorldScale.pedestrianGaitCycleTiles(100),WorldScale.pedestrianGaitCycleTiles(1.5));
console.log(`Pedestrian gait stride passed: ${base.toFixed(4)} tiles per cycle at default actor height`);
