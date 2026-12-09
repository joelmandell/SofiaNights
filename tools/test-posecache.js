#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const S=new Function(fs.readFileSync(path.join(__dirname,'../game/js/posecache.js'),'utf8')+'\nreturn SofiaPoseCache;')();
let next=0,deleted=[];
const c=S.create(()=>++next,b=>deleted.push(b),48,2);
const a=new Float32Array(4),b=new Float32Array(4),d=new Float32Array(4),e=new Float32Array(4);
c.begin();assert.deepEqual(c.acquire([a,b,a]),[1,2,1]);
assert.deepEqual(c.acquire([a,b]),[1,2]);assert.equal(c.stats().uploads,2);
assert.deepEqual(c.acquire([d]),[3]);assert.equal(c.acquire([e]),null,'evicted current frame buffer');
assert.equal(c.stats().bytes,48);
c.begin();assert.deepEqual(c.acquire([e,b]),[4,2]);assert(deleted.includes(1));
c.begin();c.begin();c.begin();assert.equal(c.stats().bytes,0);c.clear();
const fail=S.create(()=>null,()=>{},32);fail.begin();assert.equal(fail.acquire([a]),null);assert.equal(fail.stats().bytes,0);
console.log('GPU pose cache contracts passed: reuse, frame pinning, budget, expiry and fallback');
