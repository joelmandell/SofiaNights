'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const pathModule=require('node:path');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const context=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date});
vm.runInContext(source+'\nglobalThis.liveTrial=SofiaLive;',context);
const L=context.liveTrial,path={pts:[[0,0],[40,0]],cum:[0,40],len:40};
L.routePaths=()=>[path];
const t0=2_000_000_000_000;
const row=(observedAt,x=5)=>({id:'bus:stable-84',kind:'bus',num:'84',routeId:'A84',lineKnown:true,x,y:5,bearing:90,observedAt,speed:4,stopped:false});
const apply=(at,r=row(at))=>L.apply({rows:[r],coverage:new Set(['bus']),feedAt:at},at);
const close=(a,b,m)=>assert(Math.abs(a-b)<.002,m);

apply(t0);
assert.equal(L.covered('bus',t0),false,'simulated service stopped before fade-out interval');
assert.equal(L.list('bus',t0).length,0,'live actor appeared before simulated fade-out completed');
close(L.simOpacity('bus','84',t0),1,'sim source did not begin fully visible');
close(L.simOpacity('bus','84',t0+325),1,'sim source became translucent before the live handoff');
assert.equal(L.covered('bus',t0+L.HANDOFF_MS),true,'live source did not take ownership at transition boundary');
const incoming=L.list('bus',t0+L.HANDOFF_MS)[0];
assert(incoming&&incoming.source==='live'&&incoming.live===true,'fresh incoming source label is not live');
close(incoming.handoffOpacity,1,'live actor did not finish its fade-in');
close(L.simOpacity('bus','84',t0+L.HANDOFF_MS),0,'sim source remained visible after live admission');

const expiry=t0+L.MAX_AGE+1;
assert.equal(L.covered('bus',expiry),true,'sim fallback took ownership before stale fade completed');
const stale=L.list('bus',expiry)[0];
assert(stale&&stale.source==='stale'&&stale.live===false&&stale.observedAt===t0,'expired observation was mislabeled as current live data');
close(stale.handoffOpacity,1,'stale source did not begin visible');
close(L.simOpacity('bus','84',expiry+325),0,'sim actor overlapped the outgoing stale actor');
const staleMid=L.list('bus',expiry+325)[0];close(staleMid.handoffOpacity,1,'stale source became translucent before simulation resumed');
assert.equal(L.list('bus',expiry+L.HANDOFF_MS+1).length,0,'stale source remained after its exit fade');
// Road fleets do not call covered(); opacity ownership must still return to
// simulation after stale expiry, without relying on the tram consumer.
close(L.simOpacity('bus','84',expiry+L.HANDOFF_MS+1),1,'sim fallback stayed hidden after stale exit without a covered() caller');
assert.equal(L.covered('bus',expiry+L.HANDOFF_MS+1),false,'stale source retained service ownership after fade');

// A fresh observation interrupting the stale exit restarts a serial handoff.
const comeback=expiry+400;
apply(comeback,row(comeback,5.2));
assert.equal(L.covered('bus',comeback),false,'reappearing live source overlapped the remaining sim fade');
assert.equal(L.list('bus',comeback).length,0,'reappearance skipped the staged incoming interval');
assert(L.list('bus',comeback+L.HANDOFF_MS)[0]?.source==='live','reappearance did not restore the live source');

// A newly blocked candidate must yield ownership immediately for collision
// safety; visuals may pop on this exceptional path, but simulation is restored.
L.setClearance(()=>false);
assert.equal(L.list('bus',comeback+L.HANDOFF_MS).length,0,'blocked live actor remained visible');
assert.equal(L.simOpacity('bus','84',comeback+L.HANDOFF_MS),1,'blocked live actor did not release simulated fallback');
assert.equal(L.handoffs.get('bus:84').phase,'sim','collision rejection did not yield service ownership to simulation');
assert.equal(L.covered('bus',comeback+L.HANDOFF_MS+1),false,'blocked live actor matured into covered service while fallback was required');
assert.equal(L.simOpacity('bus','84',comeback+L.HANDOFF_MS+1),1,'blocked live actor did not retain visible simulated fallback');

// Exercise the actual copied road opacity owner and verify both copied
// renderer paths consume the same per-actor alpha for handoff actors.
const root=pathModule.join(__dirname,'..'),driverSource=fs.readFileSync(pathModule.join(root,'game/js/drivers.js'),'utf8');
const start=driverSource.indexOf('function busOpacity(');assert(start>=0,'copied Drivers.busOpacity missing');
const open=driverSource.indexOf('{',start);let depth=0,end=-1;
for(let i=open;i<driverSource.length;i++){if(driverSource[i]==='{')depth++;else if(driverSource[i]==='}'&&--depth===0){end=i+1;break;}}
const busOpacity=new Function('BUS_EXIT_FADE_SECONDS',`return (${driverSource.slice(start,end)});`)(1);
close(busOpacity({source:'live',handoffOpacity:.42}),1,'actual bus opacity owner faded a live bus');
close(busOpacity({source:'stale',handoffOpacity:.37}),1,'actual bus opacity owner faded a stale bus');
close(busOpacity({source:'sim',handoffOpacity:.58}),1,'actual bus opacity owner faded a simulated bus');
const glSource=fs.readFileSync(pathModule.join(root,'game/js/render3d.js'),'utf8');
const canvasSource=fs.readFileSync(pathModule.join(root,'game/js/render.js'),'utf8');
const tramSource=fs.readFileSync(pathModule.join(root,'game/js/trams.js'),'utf8');
assert(glSource.includes("kind:'tram',opacity:1"),'actual WebGL tram collector can make a tram translucent');
assert(glSource.includes('const opacity=1;'),'actual WebGL tram mesh is not held opaque');
assert(canvasSource.includes('const opacity=1;'),'actual Canvas tram mesh is not held opaque');
assert(/c\.save\(\);\s*c\.globalAlpha\s*=\s*1;\s*for \(const bus of Drivers\.visibleBuses\)/.test(canvasSource),
  'Canvas bus pass can inherit transparency from another drawing operation');
assert(/c\.save\(\);c\.globalAlpha=1;\s*const opacity=1;/.test(canvasSource),
  'Canvas tram pass can inherit transparency from another drawing operation');
assert(/source:\s*'sim',[\s\S]{0,100}handoffOpacity:1/.test(tramSource),'simulated tram opacity is not held solid through source changes');

console.log('Staged live/sim handoff tests passed:',{
  serialLiveIn:true,truthfulStaleLabel:true,serialLiveOut:true,
  interruptionReappearance:true,collisionPriorityFallback:true,
  actualRoadOpacity:true,actualCanvasAndWebGLTramAlpha:true,
  canvasTransitAlphaIsolation:true,durationMs:L.HANDOFF_MS
});
