'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const modules=['util','data','geo','roads','streets','trams','live']
 .map(n=>fs.readFileSync(require.resolve('../game/js/'+n+'.js'),'utf8')).join('\n');
new Function('assert',`
const window={},document={};
const TRAM_ROUTES=[{num:'P',id:'TMP',paths:[[[10,20],[40,20]]],stops:[]}];
const TRAM_STOPS=[{n:'East',nums:['P'],x:35,y:20},{n:'West',nums:['P'],x:12,y:20}];
const TRAM_RAILS=[];
`+modules+`
{
SofiaLive.HANDOFF_MS=0;
let now=Date.now()-40000;
const fix=(x,bearing=null,y=20,tripId='trip')=>{
 now+=4000;
 const row={kind:'tram',routeId:'TMP',num:'P',tripId,id:'coach',x,y,bearing,speed:5,observedAt:now};
 SofiaLive.apply({rows:[row],coverage:new Set(['tram']),feedAt:now},now);
};
const eta=x=>Trams.nextAt(x,20,.1).eta.find(e=>e.live);
function unknown(){
 const tr=Trams.list()[0];
 assert.equal(tr.source,'live');
 assert(Number.isFinite(tr.ang));
 for(const x of [12,35]){
  assert.equal(eta(x)?.seconds,null,'untrusted heading produced an arrival');
  assert.equal(eta(x).live,true);
 }
}
Trams.setLive([{num:'P',x:20,y:20}]);
assert.equal(eta(35).seconds,null);
Trams.setLive(null);
fix(20);unknown();assert(Trams.nextAt(35,20,.1).eta.some(e=>!e.live&&Number.isFinite(e.seconds)),'unpaired observation erased simulated estimate');
fix(20);unknown();assert(Trams.nextAt(35,20,.1).eta.some(e=>!e.live&&Number.isFinite(e.seconds)),'unpaired observation erased simulated estimate');
fix(21);
assert(eta(35).seconds>0);
assert.equal(eta(12),undefined);
fix(21);
assert(eta(35).seconds>0);
fix(21,null,20,'other');unknown();
fix(21,0,20,'other');unknown();
fix(21,270,20,'other');
assert(eta(12).seconds>0);
assert.equal(eta(35),undefined);
fix(22,270,24,'other');
assert(Trams.list()[0].transitionBlocked);
unknown();
}`)(assert);
console.log('Live tram ETA direction, trip changes and held observations passed');
