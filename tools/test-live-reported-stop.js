'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=['transit-calendar-data','transit-routes-data','live']
  .map(n=>fs.readFileSync(require.resolve('../game/js/'+n+'.js'),'utf8')).join('\n');
new Function('assert','window','document',source+`
const data=SOFIA_TRANSIT_CALENDAR;
const now=Date.parse(data.first+'T12:00:00Z');
const modes=new Set();
for(const [at,[name,routes]] of Object.entries(data.platforms)){
  assert(name.length&&routes.length);
  for(const routeId of routes){
    const mode=SofiaLive.mode(routeId);
    if(!mode?.lineKnown)continue;
    modes.add(mode.kind);
    const row={...mode,routeId,at,source:'live',observedAt:now,tripId:'fixture'};
    const lookup=extra=>SofiaLive.reportedStop({...row,...extra},now);
    assert.equal(lookup({}),name);
    assert.equal(lookup({startDate:data.first.replaceAll('-','')}),name);
    for(const bad of [{source:'stale'},{source:'sim'},{transitionBlocked:true},{routeId:'unmapped'},
      {at:'constructor'},{at:'__proto__'},{tripId:null},{observedAt:now-120000},
      {observedAt:now+60000},{startDate:'19000101'},{startDate:'invalid'},{lineKnown:false}])
      assert.equal(lookup(bad),null);
  }
}
assert.deepEqual([...modes].sort(),['bus','tram','trolleybus']);
`)(assert,{},{});
