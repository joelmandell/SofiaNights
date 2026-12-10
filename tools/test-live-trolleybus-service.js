#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const files=['util','data','geo','tramroutes','transit-routes-data','roads','signals-data','streets','live','rival','world','trams','drivers','render','occupancy'];
const code=files.map(n=>fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const prefix="let randomSeed=0x5f3759df;Math.random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};const window={},document={};const storage=new Map();const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};\n";
const check=`return (()=>{
const assert=(x,m)=>{if(!x)throw Error(m);};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.build();Drivers.seed(4);Trams.fit(0,GRID);Drivers.update(.05,R);Trams.update(0);
const buses=Drivers.buses.filter(b=>b.kind==='trolleybus');assert(buses.length>0,'actual Drivers owner did not build a bus fallback');
const fallback=buses.find(b=>b.source!=='live'&&b.source!=='stale');assert(fallback,'actual bus unexpectedly marked live/stale');
const savedFleet=Drivers.fleet.slice(),savedBuses=Drivers.buses.slice();Drivers.fleet.splice(0);Drivers.buses.splice(0,Drivers.buses.length,fallback);
// Remove unrelated rail actors from this isolated module fixture. Production
// trams have their own service-identity regression in test-live-integration.
Trams.fit(1,1);R.peds=[];R.buildPedGrid();Drivers.refreshVehicleIndex();
const p=Drivers.placeBus(fallback),bearing=(Math.atan2(p.ux??Math.cos(p.ang),-(p.uy??Math.sin(p.ang)))*180/Math.PI+360)%360,now=Date.now();
const row={id:'bus:same-service-live',kind:'trolleybus',num:String(fallback.num),routeId:'A'+fallback.num,lineKnown:true,x:p.x,y:p.y,bearing,observedAt:now,speed:4,stopped:false,source:'live'};
const occupancy=SofiaLiveOccupancy.create({SofiaLive,Drivers,Renderer:R,Trams,VehicleGeometry});SofiaLive.HANDOFF_MS=0;SofiaLive.setClearance((pose,prev)=>occupancy(pose,prev));
assert(!occupancy({...row,id:'bus:unknown-line',lineKnown:false},null),'unknown-line live actor was exempted from bus occupancy');
assert(!occupancy({...row,id:'bus:different-line',num:String(fallback.num)+'-other'},null),'different-route live actor was exempted from bus occupancy');
assert(occupancy(row,null),'same-service live trolleybus was rejected by its actual simulated fallback footprint');
assert(!occupancy({...row,id:'cross-mode',kind:'bus'},null),'same-number different mode was exempted');
const ped=R.makePed(p.x+.02,p.y+.02);Object.assign(ped,{tx:p.x+2,ty:p.y+2,state:'walk',boarding:false,gone:false});R.peds=[ped];R.buildPedGrid();
const route=R.pedRoute;R.pedRoute=(q,x,y)=>[{x,y}];
assert(R.beginBoarding(ped,p.x+.03,p.y+.03,fallback),'real trolleybus boarding claim was not established');R.pedRoute=route;
assert(ped.crossingJunction&&ped.boardingVehicle===fallback,'boarding claim lost owner');
assert(!occupancy(row,null),'same-service exemption bypassed active boarding claim');
R.peds=[];R.buildPedGrid();assert(!occupancy(row,null),'unindexed passenger claim was bypassed');
ped.state='inside';Drivers.updatePedestrianCrossing(ped,false);
assert(occupancy(row,null),'released boarding claim still blocked handoff');
SofiaLive.apply({rows:[row],coverage:new Set(['trolleybus']),feedAt:now},now);
assert(SofiaLive.list('trolleybus',now).some(v=>v.id===row.id),'first same-service live fix did not become visible');
assert(!Drivers.visibleBuses.includes(fallback),'Drivers did not suppress the replaced same-service fallback');
Drivers.refreshVehicleIndex();
assert(!occupancy({...row,id:'bus:against-live'},null),'live bus actor was exempted as simulated same-service fallback');
SofiaLive.HANDOFF_MS=650;SofiaLive.at=now-SofiaLive.MAX_AGE-1;SofiaLive.feedAt=now-SofiaLive.MAX_AGE-1;
assert(SofiaLive.list(undefined,now).some(v=>v.id===row.id&&v.source==='stale'),'real live row did not enter stale transition');
Drivers.refreshVehicleIndex();
const staleRow=Drivers.visibleBuses.find(v=>v.id===row.id&&v.source==='stale');
assert(staleRow&&Drivers.placeBus(staleRow)===staleRow,'stale road pose did not pass through the real bus position adapter');
assert(!occupancy({...row,id:'bus:against-stale'},null),'stale bus actor was exempted as simulated same-service fallback');
return {realBusOwner:true,simSourceMarker:fallback.source??null,sameServiceAdmission:true,fallbackSuppressed:true,unknownLineBlocked:true,differentRouteBlocked:true,liveAndStaleNeverExempted:true};
})();`;
console.log('Live trolleybus same-service and boarding occupancy passed:',new Function(prefix+code+'\n'+check)());
