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
const stop={s:fallback.s,x:p.x,y:p.y},end={s:fallback.s+1};
Object.assign(fallback,{r:{...fallback.r,stops:[stop,end]},stop:0,stopProfileSpeed:0,wait:2,doorOpen:1});
ped.transitLeg='waiting';
ped.transitPlan={vehicleId:fallback.id,runId:fallback.r.id,routeNum:String(fallback.num),kind:'trolleybus',dir:1,
  boardStop:stop,destinationStop:end,errandTarget:{x:ped.tx,y:ped.ty}};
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

const tunnelCheck=`return (()=>{
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const L=SofiaLive,now=Date.now();
L.HANDOFF_MS=0;
const meta={kind:'trolleybus',id:'trolleybus:covered',routeId:'TB5',num:'5',lineKnown:true,source:'live',speed:5,stopped:false};
const path=L.routePaths(meta).find(p=>StreetGeometry.busTunnels(p).length);
const spans=StreetGeometry.busTunnels(path);
assert(spans.length===1,'covered line was broken into intermittent runs');
const {start,end}=spans[0];
assert(end-start>17,'long live route chord lost its tunnel');
const fix=(s,t)=>({...meta,...L.point(path,s,1),observedAt:t});
const send=row=>L.apply({rows:[row],feedAt:row.observedAt,coverage:new Set([meta.kind])},row.observedAt);
const inside=fix(start+2,now);
const below=L.roadLevel(inside);
assert(below.underground&&!inside.underground,'first observation mutated or lost its level');
assert(!L.roadLevel({...inside,lineKnown:false}).underground,'unknown service inferred underground');
assert(!L.roadLevel({...inside,bearing:inside.bearing+180}).underground,'wrong direction inferred underground');
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[inside]});
Drivers.build();Drivers.seed(0);
const occupancy=SofiaLiveOccupancy.create({SofiaLive:L,Drivers,Renderer:R,Trams,VehicleGeometry});
L.setClearance(occupancy);
send(inside);
assert(L.list(meta.kind,now)[0]?.underground,'surface pedestrian blocked first underground fix');
const blocker={id:'car:below',kind:'van'};
Drivers.__moveIndexedVehicle(blocker,'van',{x:inside.x,y:inside.y,ang:0,underground:true});
assert(!occupancy(below),'underground car ignored');
Drivers.refreshVehicleIndex();
assert(occupancy(below),'removed underground car still blocks');
assert(!occupancy(inside),'surface pedestrian ignored');
L.setClearance(null);
L.tracks.clear();L.handoffs.clear();
send(fix(start-.7,now));
send(fix(start+.7,now+10000));
const track=L.tracks.get(meta.id);
assert(track.motion,'unmatched entrance');
let last=-Infinity;
for(let i=0;i<=20;i++){
 const t=track.start+track.duration*i/20;
 const p=L.list(meta.kind,t)[0];
 assert(p&&p.handoffOpacity===1,'portal caused a handoff');
 if(i<10)assert(!p.underground,'jumped to future underground fix');
 if(i>10)assert(p.underground,'failed to enter tunnel');
 if(i>=6&&i<=14){
   assert(p.portalDepth>last,'non-monotone entrance');
   last=p.portalDepth;
 }
}
return {line:meta.num,start,end};})();`;
console.log('Live road level and clearance passed:',new Function(prefix+code.replace('    build, update, seed, phase,','    build, update, seed, phase, __moveIndexedVehicle:moveIndexedVehicle,')+'\n'+tunnelCheck)());
