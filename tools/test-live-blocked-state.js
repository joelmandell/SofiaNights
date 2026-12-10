'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const context=vm.createContext({WorldScale:{toMetres:n=>n*25},GRID:96,Math,Date});
vm.runInContext(source+'\nglobalThis.liveTrial=SofiaLive;',context);
const L=context.liveTrial,path={pts:[[0,0],[40,0]],cum:[0,40],len:40};L.routePaths=()=>[path];
const t0=2_000_000_000_000;
const row=(observedAt,x=5)=>({id:'bus:blocked-84',kind:'bus',num:'84',routeId:'A84',lineKnown:true,x,y:5,bearing:90,observedAt,speed:4,stopped:false});
const apply=at=>L.apply({rows:[row(at)],coverage:new Set(['bus']),feedAt:at},at);
apply(t0);
const stale=t0+L.MAX_AGE+1;
L.covered('bus',stale);L.list('bus',stale);
const comeback=stale+400;apply(comeback);L.list('bus',comeback);L.list('bus',comeback+L.HANDOFF_MS);
// This probe uses only SofiaLive; no citizen-transit occupancy guard is loaded.
L.setClearance(()=>false);
const blockedAt=comeback+L.HANDOFF_MS;
for(let dt=0;dt<=L.HANDOFF_MS*3;dt+=100){
  const now=blockedAt+dt;
  assert.equal(L.list('bus',now).length,0,'blocked live observation was rendered');
  assert.equal(L.covered('bus',now),false,'blocked observation hid simulation ownership');
  assert.equal(L.simOpacity('bus','84',now),1,'blocked observation faded out simulation');
  assert.equal(L.handoffs.get('bus:84').phase,'sim','blocked observation did not remain in sim-owned phase');
}
const recoveredAt=blockedAt+L.HANDOFF_MS*3+100;
L.setClearance(()=>true);
let recovered=L.list('bus',recoveredAt);
assert.equal(recovered.length,0,'cleared observation skipped the serial recovery fade');
assert.equal(L.handoffs.get('bus:84').phase,'toLive','clearance recovery did not restart live handoff');
assert.equal(L.covered('bus',recoveredAt),false,'service ownership switched before resumed fade');
assert.equal(L.simOpacity('bus','84',recoveredAt),1,'sim bus disappeared at resumed transition start');
recovered=L.list('bus',recoveredAt+L.HANDOFF_MS);
assert.equal(recovered[0].handoffOpacity,1,'resumed live fade did not complete');
assert.equal(L.covered('bus',recoveredAt+L.HANDOFF_MS),true,'live service did not take ownership after fade');
assert.equal(L.simOpacity('bus','84',recoveredAt+L.HANDOFF_MS),0,'sim fallback remained visible after resumed handoff');
console.log('Live blocked ownership and retry verified:',{blockedMilliseconds:L.HANDOFF_MS*3,simVisibleThroughout:true,clearanceRetry:true,resumedFadeMs:L.HANDOFF_MS,citizenOccupancyGuardLoaded:false});
