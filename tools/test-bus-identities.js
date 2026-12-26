'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const snapshot=new Function('reverse',prefix+code+`
  if(reverse)SOFIA_BUS.reverse();
  Drivers.update(.001,null);
  return Drivers.buses.map(b=>({
    id:b.id,run:b.r.id,slot:b.slot,line:b.num,points:b.r.pts,stops:b.r.stops
  })).sort((a,b)=>a.id.localeCompare(b.id));
`);
const fleet=snapshot(false);
assert.deepEqual(fleet.filter(b=>b.line==="260").map(b=>b.run),["260:shape:jlytyc"]);
assert.equal(fleet.length,156);
assert.equal(new Set(fleet.map(b=>b.id)).size,fleet.length);
assert.equal(new Set(fleet.map(b=>b.run)).size,100);
assert.deepEqual(snapshot(true),fleet);
console.log('100 bus runs and 156 vehicle identities survive source reordering');
