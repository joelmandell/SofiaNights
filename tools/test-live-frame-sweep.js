'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date,clearInterval,clearTimeout});
vm.runInContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\nglobalThis.live=SofiaLive;',ctx);
const L=ctx.live;
L.routePaths=()=>[{pts:[[10,10],[12,10]],cum:[0,2],len:2}];
L.HANDOFF_MS=0;
for(const kind of ['tram','bus','trolleybus']){
 const t=2e12,id=kind+':frame';
 for(const [at,x] of [[t,10],[t+10000,12]]){
  const row={kind,id,num:'1',routeId:kind+'1',x,y:10,bearing:90,observedAt:at,speed:5,stopped:false};
  L.apply({rows:[row],coverage:new Set([kind]),feedAt:at},at);
 }
 const frame=at=>{
  L.beginSimulationFrame(at,.05);
  L.commitPending(at);
  L.captureSimulationFrame();
  return L.list(kind,at)[0];
 };
 const first=frame(t+12000);
 L.list(kind,t+12030);
 const second=frame(t+12050);
 assert(second.x>first.x);
 assert.equal(second.sweepFrom.x,first.x,'sweep origin must be the preceding simulation pose');
 const third=frame(t+12055);
 assert.equal(third.sweepFrom.x,second.x,'sub-16ms frame lost sweep');
 L.stop();
 assert.equal(L.framePrevious.size,0);
 assert.equal(L.frameCurrent.size,0);
}
console.log('Live tram, bus and trolleybus sweeps retain the preceding simulation pose');
