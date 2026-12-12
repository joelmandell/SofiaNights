#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../game/js');
const files=['util','data','geo','tramroutes','transit-routes-data','roads','signals-data','streets','live','rival','world','drivers','render','occupancy'];
let tram=fs.readFileSync(path.join(root,'trams.js'),'utf8');
tram=tram.replace('    routes,','    __fleet:()=>fleet, __pointAt:pointAt, routes,');
const code=files.map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n')+'\n'+tram;
const prefix="let randomSeed=0x5f3759df;Math.random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};const window={},document={};const storage=new Map();const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};\n";
const check=`return (()=>{
const assert=(x,m)=>{if(!x)throw Error(m)};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.build();Drivers.update(0,R);Trams.fit(0,GRID);Trams.update(0);
const fleet=Trams.__fleet();
const firstSnapshot=Trams.list().filter(t=>t.source==='sim'),firstIds=firstSnapshot.map(t=>t.id);
assert(firstIds.length>0&&firstIds.every(Boolean),'simulated tram snapshot omitted stable actor IDs');
assert(new Set(firstIds).size===firstIds.length,'simulated tram actor IDs are not unique');
assert(firstSnapshot.every(t=>t.id===t.vehicleId&&t.id.startsWith('tram:sim:')&&TRAM_ROUTES.some(r=>r.id===t.routeId)),'simulated tram identity is not source-linked');
Trams.update(.05);
assert(JSON.stringify(Trams.list().filter(t=>t.source==='sim').map(t=>t.id))===JSON.stringify(firstIds),'simulated tram IDs changed during movement');
const findFixture=exclude=>{for(const tr of fleet){if(exclude!=null&&(Array.isArray(exclude)?exclude.some(n=>String(tr.route.num)===String(n)):String(tr.route.num)===String(exclude)))continue;for(const st of tr.path.stops){if(st.s<=.05||st.s>=tr.path.len-.05)continue;const p=Trams.__pointAt(tr.path,st.s);if(Math.hypot(st.x-p.x,st.y-p.y)<1.2)return {tr,st};}}return null;};
const onStopCount=(tr,st)=>{let n=0;const off=Trams.onStop(x=>{if(x===tr)n++;});tr.s=st.s-.01;tr.dir=1;tr.dwell=0;tr.speed=.42;Trams.update(.05);off();return n;};
const unrepresented=findFixture(null);assert(unrepresented,'no real interior stop fixture');
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'uncovered simulated tram did not emit stop callback');
const otherRoute=TRAM_ROUTES.find(route=>String(route.num)!==String(unrepresented.tr.route.num));assert(otherRoute,'no distinct tram service for partial coverage');
const now=Date.now();SofiaLive.HANDOFF_MS=0;SofiaLive.setClearance(()=>true);
const row=(id,routeId,num,observedAt)=>({id,kind:'tram',num:String(num),routeId,tripId:id,lineKnown:true,x:20,y:20,bearing:90,speed:1,stopped:false,observedAt,source:'live'});
const unrepresentedLive=row('tram:partial-other-service',otherRoute.id,otherRoute.num,now);SofiaLive.apply({rows:[unrepresentedLive],coverage:new Set(['tram']),feedAt:now},now);
assert(SofiaLive.covered('tram'),'partial tram coverage fixture was not active');
assert(Trams.list().some(t=>t.source==='sim'&&String(t.num)===String(unrepresented.tr.route.num)),'unrepresented simulated service was incorrectly removed');
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'partial feed coverage suppressed an unrepresented simulated line stop event');
const represented=findFixture(unrepresented.tr.route.num);assert(represented,'no second, distinct real stop fixture');
const representedRoute=TRAM_ROUTES.find(route=>String(route.num)===String(represented.tr.route.num));assert(representedRoute,'represented route source missing');
function observation(id,tr,time){
  const p=Trams.__pointAt(tr.path,tr.s,tr.dir);
  const bearing=(Math.atan2(p.dx*tr.dir,-p.dy*tr.dir)*180/Math.PI+360)%360;
  const fix={...row(id,tr.route.id,tr.route.num,time),x:p.x,y:p.y,bearing};
  assert(Trams.tramReplacement(fix)===tr.id,'aligned tram was not matched to its departure');
  return fix;
}
const peers=fleet.filter(t=>t!==represented.tr&&t.route===represented.tr.route);
assert(peers.length,'missing same-line departure fixture');
const liveSame=observation('tram:represented-service',represented.tr,now+1);SofiaLive.apply({rows:[liveSame],coverage:new Set(['tram']),feedAt:now+1},now+1);
assert(peers.every(t=>Trams.list().some(p=>p.id===t.id)),'single fix erased other departures');
assert(!Trams.list().some(p=>p.id===represented.tr.id),'duplicate observed departure');
assert(onStopCount(represented.tr,represented.st)===0,'represented simulated fallback emitted a stop event');
// Multiple live services suppress only their matching simulated runs.
const third=findFixture([unrepresented.tr.route.num,represented.tr.route.num]);assert(third,'no third service for multi-line coverage');
const thirdRoute=TRAM_ROUTES.find(route=>String(route.num)===String(third.tr.route.num));assert(thirdRoute,'third route source missing');
SofiaLive.stop();const multiAt=now+2;const rowOne=observation('tram:multi-one',represented.tr,multiAt),rowTwo=observation('tram:multi-two',third.tr,multiAt);
SofiaLive.apply({rows:[rowOne,rowTwo],coverage:new Set(['tram']),feedAt:multiAt},multiAt);
assert(onStopCount(represented.tr,represented.st)===0&&onStopCount(third.tr,third.st)===0,'multiple represented lines emitted simulated stop events');
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'multiple live lines suppressed a separate fallback service');
// Unknown route IDs do not identify a bundled line, even while the mode is covered.
SofiaLive.stop();const unknownAt=now+2,unknown=row('tram:unknown-line','TM99999','TM99999',unknownAt);unknown.lineKnown=false;
SofiaLive.apply({rows:[unknown],coverage:new Set(['tram']),feedAt:unknownAt},unknownAt);
assert(SofiaLive.covered('tram'),'unknown-line tram feed did not establish mode coverage');
assert(Trams.list().some(t=>t.source==='sim'&&String(t.num)===String(unrepresented.tr.route.num)),'unknown line displaced a known simulated service');
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'unknown line identity suppressed an unrelated simulated stop event');
// An empty snapshot can claim mode coverage but represents no individual line.
SofiaLive.stop();const emptyAt=now+3;SofiaLive.HANDOFF_MS=0;SofiaLive.apply({rows:[],coverage:new Set(['tram']),feedAt:emptyAt},emptyAt);
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'empty coverage without line identity suppressed a simulated stop event');
// Expired observations return to simulation and do not keep suppressing stop events.
SofiaLive.stop();const staleAt=now+4,stale=row('tram:stale-service',otherRoute.id,otherRoute.num,staleAt);SofiaLive.apply({rows:[stale],coverage:new Set(['tram']),feedAt:staleAt},staleAt);
SofiaLive.HANDOFF_MS=0;SofiaLive.at=staleAt-SofiaLive.MAX_AGE-1;SofiaLive.feedAt=SofiaLive.at;
assert(onStopCount(unrepresented.tr,unrepresented.st)===1,'stale service observation continued to suppress simulated stop events');
return {stableSimulatedIDs:firstIds.length,uncoveredStopCallback:true,partialCoverageStillEmitsForFallback:true,representedFallbackSuppressed:true,multipleServiceCoverageScoped:true,unknownRouteDoesNotSuppress:true,emptyCoverageDoesNotSuppress:true,staleFeedReturnsToSimulation:true,simulatedFallbackStillListed:true,unrepresentedService:String(unrepresented.tr.route.num),representedService:String(represented.tr.route.num)};
})();`;
console.log('Real-module tram stop event audit:',new Function(prefix+code+'\n'+check)());
