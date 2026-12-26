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

// A blocked vehicle must not restart the handoff for a clear sibling.
for(const kind of ['bus','tram','trolleybus'])for(const reverse of [false,true]){
 L.tracks.clear();L.handoffs.clear();L.setClearance(null);
 const good={...row(t0),id:kind+':clear',kind};
 const bad={...good,id:kind+':blocked',x:10};
 const rows=reverse?[bad,good]:[good,bad];
 L.apply({rows,coverage:new Set([kind]),feedAt:t0},t0);
 const start=t0+L.HANDOFF_MS;
 assert.equal(L.list(kind,start).length,2);
 L.setClearance(p=>p.id!==bad.id);
 for(let i=0;i<8;i++){
  const at=start+i*100;
  const shown=L.list(kind,at);
  assert.equal(shown.length,1,kind+' lost its unblocked vehicle');
  assert.equal(shown[0].id,good.id);
  assert(L.covered(kind,at));
  assert.equal(L.simOpacity(kind,'84',at),0);
 }
 L.setClearance(()=>false);
 assert.equal(L.list(kind,start+900).length,0);
 assert.equal(L.simOpacity(kind,'84',start+900),1);
}

// Expiring one old observation must not retire a freshly updated line.
L.tracks.clear();L.handoffs.clear();L.setClearance(null);
const pair=[row(t0),{...row(t0,10),id:'bus:older'}];
L.apply({rows:pair,coverage:new Set(['bus']),feedAt:t0},t0);
assert(L.covered('bus',t0+L.HANDOFF_MS));
const later=t0+L.MAX_AGE+1;
apply(later);
assert.equal(L.list('bus',later).length,1);
assert.equal(L.simOpacity('bus','84',later+L.HANDOFF_MS),0,'expired sibling retired a fresh service');
apply(later+1000);
assert.equal(L.list('bus',later+1000).length,1,'fresh update interrupted a visible service');

// A partial snapshot can lose the entire mode. No old track remains to
// finish a handoff, so its simulated service must be visible immediately.
const partialAt=later+2000;
const tram={...row(partialAt),kind:'tram',id:'tram:only',num:'1'};
L.apply({rows:[tram],coverage:new Set(['tram']),feedAt:partialAt},partialAt);
assert.equal(L.list('bus',partialAt).length,0);
assert.equal(L.simOpacity('bus','84',partialAt),1,'absent mode retained live ownership');
assert(!L.handoffs.has('bus:84'),'unrepresented service retained a handoff');
assert(L.covered('tram',partialAt+L.HANDOFF_MS));

// Missing one fix in a still-covered mode is different. Keep its ownership
// until the observation expires, then release even if the feed is fresh.
const nextAt=partialAt+30000;
const other={...tram,num:'7',id:'tram:other',observedAt:nextAt};
L.apply({rows:[other],coverage:new Set(['tram']),feedAt:nextAt},nextAt);
assert.equal(L.simOpacity('tram','1',nextAt),0);
const expiredAt=partialAt+L.MAX_AGE+1;
assert.equal(L.list('tram',expiredAt).length,1);
assert.equal(L.simOpacity('tram','1',expiredAt),1,'old fix hid fallback under a fresh header');
assert.equal(L.simOpacity('tram','7',expiredAt),0);
const staleAt=nextAt+L.MAX_AGE+1;
assert.deepEqual(Array.from(L.list('tram',staleAt),p=>p.num),['7'],'feed expiry resurrected an already expired vehicle');
assert.equal(L.simOpacity('tram','1',staleAt),1);
const resumeAt=staleAt+10000;
apply(resumeAt);
assert(L.covered('bus',resumeAt+L.HANDOFF_MS));
const late=resumeAt+L.MAX_AGE+60000;
assert.equal(L.list('bus',late).length,0,'long pause replayed a stale fix');
assert.equal(L.simOpacity('bus','84',late),1,'long pause hid fallback');
