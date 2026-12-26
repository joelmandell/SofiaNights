'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const t=2e12,reset=t-3600000;
for(const kind of ['tram','bus','trolleybus'])for(const order of ['frame','delivery','pending']){
 const L=vm.runInNewContext(source+'\n;SofiaLive',{Set,GRID:96,WorldScale:{toMetres:n=>n*25}});
 L.routePaths=()=>[{pts:[[1,10],[40,10]],cum:[0,39],len:39}];
 const id=kind+':clock',frame=(at,x)=>({
  rows:[{kind,id,num:'1',tripId:'trip',routeId:kind+'1',x,y:10,bearing:90,observedAt:at,speed:5}],
  coverage:new Set([kind]),feedAt:at,receivedAt:at
 });
 assert(L.stage(frame(t,5),t));
 if(order!=='pending'){
  L.beginSimulationFrame(t,.05);assert(L.commitPending(t));
  L.beginSimulationFrame(t+1000,.05);L.captureSimulationFrame();
  assert(L.covered(kind,t+1000));
  assert(L.frameCurrent.has(id));
  assert.equal(L.simOpacity(kind,'1',t+1000),0);
  assert(!L.fresh(reset),'future receipt marked fresh');
  assert.equal(L.status(reset).count,0);
  assert.equal(L.simOpacity(kind,'1',reset),1);
  assert(L.stage(frame(t+2000,6),t+2000));
 }
 let notifications=0;
 L.onChange=()=>notifications++;
 if(order!=='delivery'){
  L.beginSimulationFrame(reset,.05);
  assert.equal(notifications,1);
  assert(!L.commitPending(reset),'future pending frame applied');
  assert.equal(L.tracks.size,0);
  assert.equal(L.handoffs.size,0);
 }
 assert(L.stage(frame(reset,25),reset),'valid corrected publication rejected');
 if(order==='delivery')L.beginSimulationFrame(reset,.05);
 assert(L.commitPending(reset));
 assert.equal(L.list(kind,reset).length,0,'handoff skipped');
 L.beginSimulationFrame(reset+1000,.05);L.captureSimulationFrame();
 const [p]=L.list(kind,reset+1000);
 assert.equal(p.x,25);
 assert.equal(p.sweepFrom,null,'swept across unrelated clock epochs');
 assert.equal(L.lastPublication,reset);
 assert(!L.stage(frame(reset-1000,26),reset+1000),'ordinary out-of-order frame accepted');
}
