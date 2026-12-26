'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
for(const kind of ['bus','tram','trolleybus']){
 const live=vm.runInNewContext(source+'\n;SofiaLive',{WorldScale:{toMetres:n=>n*25},GRID:96});
 const path={pts:[[1,10],[70,10]],cum:[0,69],len:69};
 live.routePaths=()=>[path];
 const id=kind+':stable',start=2e12;
 let blocked=false;
 live.setClearance(p=>!blocked||p.x<20);
 function feed(seconds,x,tripId='trip'){
  const observedAt=start+seconds*1000;
  const row={id,kind,num:'1',routeId:kind+'1',tripId,x,y:10,bearing:seconds>=120?null:90,observedAt,speed:5,stopped:false,source:'live'};
  live.apply({rows:[row],coverage:new Set([kind]),feedAt:observedAt},observedAt);
  return live.list(kind,observedAt+live.HANDOFF_MS);
 }
 assert.equal(feed(0,2)[0].x,2);
 for(let i=1;i<=5;i++){
  const held=feed(i*20,30+i);
  assert(held[0].transitionBlocked&&held[0].x===2);
 }
 const expired=start+111000;
 assert.equal(live.list(kind,expired).length,0);
 assert.equal(live.simOpacity(kind,'1',expired),1);
 assert.equal(feed(120,36,'other').length,0,'changed journey revived without corroboration');
 assert.equal(feed(140,67,'other').length,0,'implausible displacement revived expired service');
 blocked=true;
 assert.equal(feed(160,68,'other').length,0,'occupied recovery exposed a coach');
 blocked=false;
 const poses=feed(180,69,'other');
 assert.equal(poses.length,1,'fresh coherent pair did not recover service');
 assert.equal(live.list(kind,start+180000).length,0,'skipped staged handoff');
 assert.equal(poses[0].id,id);
 assert.equal(poses[0].x,69);
 assert.equal(poses[0].bearing,90);
 assert.equal(poses[0].wheelDistance,0);
 assert(!poses[0].transitionBlocked);
}
console.log('Expired holds require coherent observations and vacant re-entry');
