'use strict';
const assert=require('node:assert/strict');
const {parseMatrixArgs:parse}=require('./replay-traffic-matrix');
assert.deepEqual(parse([]),{seconds:480,seeds:[42,0,1,5170,8099],denseCity:false,requireClear:false,sampleSteps:20});
assert.deepEqual(parse(['1','0,4294967295','--sample-steps=1','--dense-city','--require-clear']),
 {seconds:1,seeds:[0,4294967295],denseCity:true,requireClear:true,sampleSteps:1});
assert.deepEqual(parse(['360','00042,0,1']).seeds,[42,0,1]);
for(const raw of ['',',42','42,','42,,1','42, ',' ','-1','+1','0x2a','4.2e1','3.0','4294967296','0,00','42,042','0,1,2,3,4,5,6,7,8,9,10,11,12'])
 assert.throws(()=>parse(['1',raw]),/distinct unsigned 32-bit seeds/,raw);
for(const args of [[''],['0'],['3601'],['1','42','--sample-steps=0'],['1','42','--sample-steps=21'],['1','42','--sample-steps=1','--sample-steps=2'],['1','42','--dense-city','--dense-city'],['1','42','--unexpected']])
 assert.throws(()=>parse(args),/Use /);
console.log('Matrix CLI defaults, exact seed tokens, range, uniqueness and flags passed without launching replay');
