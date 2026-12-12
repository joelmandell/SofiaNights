'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
let now=100000,tick,timeout;
const requests=[],cancelled=[];
const ctx={
  window:{AndroidTrams:{get:(_,id)=>requests.push(id),cancel:id=>cancelled.push(id)}},
  document:{hidden:false},Date:{now:()=>now},performance:{now:()=>now},
  setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{tick=null;},
  setTimeout:fn=>{timeout=fn;return 2;},clearTimeout:()=>{timeout=null;}
};
vm.runInNewContext(fs.readFileSync(__dirname+'/../game/js/live.js','utf8')+'\nthis.live=SofiaLive;',ctx);
const live=ctx.live;
live.start();
const first=live.pending,late=timeout;
live.tracks.set('retained',{});
ctx.document.hidden=true;
live.visibilityChanged();
assert.deepEqual(cancelled,[first]);
assert(!live.busy&&!timeout&&live.tracks.has('retained'));
live.poll(true);tick();
assert.equal(requests.length,1);
ctx.document.hidden=false;
live.visibilityChanged();
const current=live.pending;
assert(current&&current!==first);
late();live.deliver(first,null,'late');
assert.equal(live.pending,current);
assert.equal(live.error,null);
timeout();
assert.deepEqual(cancelled,[first,current]);
assert(!live.busy);
for(const delay of [2,4,8,8]){
  for(let i=1;i<delay;i++){
    now+=live.POLL;tick();assert(!live.busy,'automatic retry too early');
  }
  now+=live.POLL;tick();assert(live.busy);
  live.deliver(live.pending,null,'offline');
}
live.poll(true);
assert(live.busy,'manual refresh while visible');
vm.runInNewContext('live.parse=()=>({rows:[{}],coverage:new Set(),feedAt:Date.now()})',ctx);
live.deliver(live.pending,new Uint8Array([1]));
assert(live.pendingSnapshot);
live.visibilityChanged();
assert(!live.busy,'quick visibility changes must not poll again');
now+=live.POLL;tick();
assert(live.busy,'accepted frame restores cadence');
const native=live.pending;
live.pauseNative();
assert.equal(cancelled.at(-1),native);
live.poll(true);tick();
assert(!live.busy&&live.pendingSnapshot);
ctx.document.hidden=true;
live.resumeNative();
assert(!live.busy);
ctx.document.hidden=false;
live.visibilityChanged();
assert(live.pending&&live.pending!==native);
live.stop();
assert(!tick&&!timeout&&!live.pending&&!live.tracks.size);
live.visibilityChanged();
assert(!live.busy);
console.log('Live visibility, cancellation, bounded retries and recovery passed');
