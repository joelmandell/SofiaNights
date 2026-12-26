'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['util','walk'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
new Function('assert',`
let sampleClock=500;
const window={},document={hidden:false},performance={now:()=>sampleClock};
`+code+`
const api=window.SofiaWalk;
const world={walkable:()=>true,frontage:()=>({gap:.14})};
let session;
const bridge={start(id){session=id;return 700000;}};
assert(SofiaWalk.start(world,4,4,0));
assert(api.startNative(bridge));
const packet={session,v:1,source:'rotation',degrees:89,sample:700010,accuracy:3,rotation:0};
sampleClock+=15;
for(const invalid of [{v:2},{session:0},{degrees:NaN},{degrees:-1},{source:'relative'},
  {sample:699999},{sample:700050},{sample:Infinity},{accuracy:0},{rotation:45}]){
  assert.equal(api.heading({...packet,...invalid}),false);
}
assert(api.heading(packet));
assert.equal(SofiaWalk.pose.sensorTime,510);
assert(!api.heading(packet));
assert(!SofiaWalk.heading(45,'browser',sampleClock));
for(const rotation of [0,90,180,270]){
  sampleClock+=55;
  assert(api.heading({...packet,source:'geomagnetic',rotation,sample:sampleClock-500+700000}));
}
sampleClock+=1000;
assert(!api.heading({...packet,sample:700300}));
document.hidden=true;
assert(!api.heading({...packet,sample:701200}));
document.hidden=false;
api.stopNative();
assert(!api.heading({...packet,sample:701210}));
SofiaWalk.stop();
assert(SofiaWalk.start(world,4,4,0));
assert(api.startNative(bridge));
assert.notEqual(session,packet.session);
sampleClock+=20;
assert(!api.heading(packet));
assert(api.heading({...packet,session}));
assert(SofiaWalk.heading(60,'browser',sampleClock+2100));
assert.equal(SofiaWalk.pose.source,'browser');
`)(assert);
