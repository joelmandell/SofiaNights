'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date});
vm.runInContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\nglobalThis.live=SofiaLive;',ctx);
const L=ctx.live;
L.routePaths=()=>[{pts:[[10,10],[11,10],[11,11]],cum:[0,1,2],len:2}];
L.HANDOFF_MS=0;
for(const kind of ['tram','bus','trolleybus']){
 const t=2e12,id=kind+':fixture';
 const fix=(at,x,y,bearing,stopped=false)=>{
  const row={kind,id,num:'1',routeId:kind+'1',x,y,bearing,observedAt:at,speed:5,stopped};
  L.apply({rows:[row],coverage:new Set([kind]),feedAt:at},at);
  return L.tracks.get(id);
 };
 const a=fix(t,10,10,90);
 assert.equal(L.sample(a,t).wheelDistance,0);
 const b=fix(t+10000,11,11,180);
 assert.equal(b.motion.distance,2);
 const mid=L.sample(b,t+15000);
 assert.equal(mid.wheelDistance,1);
 assert.equal(L.sample(b,t+15000).wheelDistance,1,'camera reads must not advance wheels');
 const c=fix(t+15000,11,11,180,true);
 assert.equal(L.sample(c,c.start).wheelDistance,1,'new fix reset wheel phase');
 assert.equal(L.sample(c,c.start+c.duration/2).wheelDistance,1.75);
 assert.equal(L.sample(c,c.start+c.duration*2).wheelDistance,2,'stopped wheels drifted');
 const d=fix(t+30000,25,25,180);
 assert(d.hold);
 assert.equal(L.sample(d,d.start+d.duration).wheelDistance,2,'unmatched jump spun wheels');
}
console.log('Matched live wheel travel, interrupted playback, dwell and hold passed');
